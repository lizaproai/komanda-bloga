"""Подготовка видео к монтажу.

studio/.venv/bin/python studio/scripts/prepare.py <путь к видео> <имя ролика>

1) приводит видео к 1080x1920, 30 кадров/с (звук не обрабатывается: без шумодава и гейтов)
2) находит настоящую тишину по громкости (ffmpeg silencedetect) и предлагает склейки только там
3) расшифровывает речь (faster-whisper) с таймингом каждого слова
Результат: public/rabota/<имя>/norm.mp4, montazh.json, tekst.txt
"""
import json, os, re, subprocess, sys, time

FPS = 30
PAD = float(os.environ.get("PAUSE_PAD", "0.15"))        # сколько тишины оставлять у склейки, сек
MIN_SILENCE = float(os.environ.get("MIN_PAUSE", "0.45")) # паузы короче не режем
NOISE = os.environ.get("SILENCE_DB", "-35dB")
MODEL = os.environ.get("WHISPER_MODEL", "medium")
LANG = os.environ.get("LANG_RECH", "ru")

def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True, check=True)

def main():
    src, name = sys.argv[1], sys.argv[2]
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(here, "public", "rabota", name)
    os.makedirs(out_dir, exist_ok=True)
    norm = os.path.join(out_dir, "norm.mp4")

    t0 = time.time()
    print("1/3 Привожу видео к формату рилса...", flush=True)
    run(["ffmpeg", "-y", "-v", "error", "-i", src,
         "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p",
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
         "-c:a", "aac", "-b:a", "192k", "-ar", "48000", norm])
    dur = float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", norm]).stdout.strip())

    print("2/3 Ищу паузы...", flush=True)
    log = subprocess.run(["ffmpeg", "-v", "info", "-i", norm, "-af", f"silencedetect=noise={NOISE}:d={MIN_SILENCE}",
                          "-f", "null", "-"], capture_output=True, text=True).stderr
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
    silences = list(zip(starts, ends + [dur] * (len(starts) - len(ends))))

    keep, pos = [], 0.0
    for s, e in silences:
        cut_from = s + PAD if s > 0.05 else 0.0
        cut_to = e - PAD if e < dur - 0.05 else dur
        if cut_to - cut_from >= 0.2:
            if cut_from > pos:
                keep.append([pos, cut_from])
            pos = cut_to
    if pos < dur:
        keep.append([pos, dur])
    keep = [{"from": round(a, 3), "to": round(b, 3)} for a, b in keep if b - a >= 0.25]

    print(f"3/3 Расшифровываю речь (модель {MODEL})...", flush=True)
    os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
    import numpy as np
    from faster_whisper import WhisperModel
    audio = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", norm, "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                                         capture_output=True, check=True).stdout, np.float32)
    model = WhisperModel(MODEL, device="cpu", compute_type="int8")
    segs, _ = model.transcribe(audio, language=LANG, word_timestamps=True, vad_filter=False)
    words, phrases = [], []
    for s in segs:
        phrases.append((s.start, s.text.strip()))
        for w in s.words:
            words.append({"w": w.word.strip(), "s": round(w.start, 2), "e": round(w.end, 2)})

    props_path = os.path.join(out_dir, "montazh.json")
    old = json.load(open(props_path)) if os.path.exists(props_path) else {}
    props = {
        "video": f"rabota/{name}/norm.mp4",
        "fps": FPS,
        "segments": keep,
        "words": words,
        "hook": old.get("hook", ""),
        "hookSeconds": old.get("hookSeconds", 2.5),
        "cta": old.get("cta", {"title": "Подпишись", "nick": "@ник"}),
        "music": old.get("music"),
        "musicVolume": old.get("musicVolume", 0.12),
    }
    json.dump(props, open(props_path, "w"), ensure_ascii=False, indent=1)
    with open(os.path.join(out_dir, "tekst.txt"), "w") as f:
        for st, txt in phrases:
            f.write(f"[{int(st // 60):02d}:{st % 60:05.2f}] {txt}\n")

    kept = sum(k["to"] - k["from"] for k in keep)
    print(f"Готово за {time.time() - t0:.0f} c. Исходник {dur:.1f} c -> после пауз {kept:.1f} c, кусков: {len(keep)}")
    print(f"Файлы: {out_dir}")

if __name__ == "__main__":
    main()
