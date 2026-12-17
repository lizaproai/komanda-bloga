import React from 'react';
import {
  AbsoluteFill, Audio, OffthreadVideo, Sequence, interpolate, spring,
  staticFile, useCurrentFrame, useVideoConfig,
} from 'remotion';
import {loadFont as loadMontserrat} from '@remotion/google-fonts/Montserrat';
import style from './style.json';

const {fontFamily} = loadMontserrat('normal', {weights: ['800', '900'], subsets: ['cyrillic', 'latin']});

export type Segment = {from: number; to: number};
export type Word = {w: string; s: number; e: number};
export type ReelProps = {
  video: string;
  fps: number;
  segments: Segment[];
  words: Word[];
  hook: string;
  hookSeconds: number;
  cta: {title: string; nick: string} | null;
  music: string | null;
  musicVolume: number;
};

export const reelDuration = (p: ReelProps) =>
  Math.max(1, p.segments.reduce((n, s) => n + Math.round((s.to - s.from) * p.fps), 0));

// Переносим слова из времени исходника во время готового ролика
const remapWords = (p: ReelProps) => {
  const out: {w: string; s: number; e: number}[] = [];
  let offset = 0;
  for (const seg of p.segments) {
    const len = Math.round((seg.to - seg.from) * p.fps) / p.fps;
    for (const w of p.words) {
      const mid = (w.s + w.e) / 2;
      if (mid >= seg.from && mid < seg.to) {
        out.push({w: w.w, s: Math.max(0, w.s - seg.from) + offset, e: Math.min(len, w.e - seg.from) + offset});
      }
    }
    offset += len;
  }
  return out;
};

// Группируем слова в короткие строчки субтитров
const toLines = (words: Word[], max: number) => {
  const lines: Word[][] = [];
  let cur: Word[] = [];
  words.forEach((w, i) => {
    const prev = words[i - 1];
    const pause = prev ? w.s - prev.e > 0.35 : false;
    const endOfPhrase = prev ? /[.!?…,:;]$/.test(prev.w) : false;
    if (cur.length && (cur.length >= max || pause || endOfPhrase)) {
      lines.push(cur);
      cur = [];
    }
    cur.push(w);
  });
  if (cur.length) lines.push(cur);
  return lines;
};

const Subtitles: React.FC<{words: Word[]}> = ({words}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const lines = React.useMemo(() => toLines(words, style.wordsPerLine), [words]);
  const line = lines.find((l, i) => {
    const next = lines[i + 1];
    return t >= l[0].s && t < (next ? Math.min(next[0].s, l[l.length - 1].e + 0.6) : l[l.length - 1].e + 0.6);
  });
  if (!line) return null;
  const pop = spring({frame: frame - Math.round(line[0].s * fps), fps, config: {damping: 14, stiffness: 180}});
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: style.subtitleBottom}}>
      <div style={{
        fontFamily, fontWeight: 900, fontSize: style.subtitleSize, lineHeight: 1.1, textAlign: 'center',
        maxWidth: 940, textTransform: 'uppercase', transform: `scale(${0.85 + 0.15 * pop})`,
        WebkitTextStroke: '10px rgba(0,0,0,0.85)', paintOrder: 'stroke fill',
      }}>
        {line.map((w, i) => (
          <span key={i} style={{color: t >= w.s && t < w.e + 0.05 ? style.highlightColor : style.subtitleColor}}>
            {w.w.replace(/[.,!?…:;]+$/, '')}{i < line.length - 1 ? ' ' : ''}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const Hook: React.FC<{text: string; seconds: number}> = ({text, seconds}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const end = seconds * fps;
  const inS = spring({frame, fps, config: {damping: 12}});
  const out = interpolate(frame, [end - 8, end], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center', paddingTop: 300, opacity: out}}>
      <div style={{
        fontFamily, fontWeight: 900, fontSize: 84, lineHeight: 1.08, textAlign: 'center', maxWidth: 920,
        color: style.hookText, background: style.hookBackground, padding: '28px 40px', borderRadius: 28,
        transform: `scale(${0.6 + 0.4 * inS}) rotate(${(1 - inS) * -4}deg)`, boxShadow: '0 20px 60px rgba(0,0,0,.45)',
      }}>{text}</div>
    </AbsoluteFill>
  );
};

const Cta: React.FC<{title: string; nick: string}> = ({title, nick}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const s = spring({frame, fps, config: {damping: 13}});
  return (
    <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
      <div style={{
        transform: `translateY(${(1 - s) * 400}px)`, background: 'white', borderRadius: 40, padding: '40px 56px',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22, boxShadow: '0 30px 80px rgba(0,0,0,.5)',
      }}>
        <div style={{fontFamily, fontWeight: 800, fontSize: 56, color: '#111'}}>{nick}</div>
        <div style={{
          fontFamily, fontWeight: 900, fontSize: 52, color: 'white', background: style.accentColor,
          padding: '18px 60px', borderRadius: 20, transform: `scale(${1 + 0.04 * Math.sin(frame / 4)})`,
        }}>{title}</div>
      </div>
    </AbsoluteFill>
  );
};

export const Reel: React.FC<ReelProps> = (p) => {
  const {fps} = useVideoConfig();
  const words = React.useMemo(() => remapWords(p), [p]);
  const total = reelDuration(p);
  let start = 0;
  return (
    <AbsoluteFill style={{background: 'black'}}>
      {p.segments.map((seg, i) => {
        const len = Math.round((seg.to - seg.from) * fps);
        const from = start;
        start += len;
        const zoom = i % 2 === 1 ? style.zoomOnCuts : 1;
        return (
          <Sequence key={i} from={from} durationInFrames={len} premountFor={fps}>
            <AbsoluteFill style={{transform: `scale(${zoom})`}}>
              <OffthreadVideo
                src={staticFile(p.video)}
                startFrom={Math.round(seg.from * fps)}
                endAt={Math.round(seg.from * fps) + len}
                style={{width: '100%', height: '100%', objectFit: 'cover'}}
                volume={(f) => interpolate(f, [0, 2, len - 2, len], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}
              />
            </AbsoluteFill>
          </Sequence>
        );
      })}
      {p.music ? <Audio src={staticFile(p.music)} volume={p.musicVolume} loop /> : null}
      <Subtitles words={words} />
      {p.hook ? <Sequence durationInFrames={Math.round(p.hookSeconds * fps)}><Hook text={p.hook} seconds={p.hookSeconds} /></Sequence> : null}
      {p.cta ? <Sequence from={Math.max(0, total - Math.round(2.5 * fps))}><Cta title={p.cta.title} nick={p.cta.nick} /></Sequence> : null}
    </AbsoluteFill>
  );
};
