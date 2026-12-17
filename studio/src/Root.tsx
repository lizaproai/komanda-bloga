import React from 'react';
import {Composition} from 'remotion';
import {Reel, ReelProps, reelDuration} from './Reel';

const demo: ReelProps = {
  video: 'demo/norm.mp4',
  fps: 30,
  segments: [{from: 0, to: 3}],
  words: [],
  hook: 'Обложка ролика',
  hookSeconds: 2.5,
  cta: {title: 'Подпишись', nick: '@твой_блог'},
  music: null,
  musicVolume: 0.12,
};

export const Root: React.FC = () => (
  <Composition
    id="Reel"
    component={Reel}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={90}
    defaultProps={demo}
    calculateMetadata={({props}) => ({
      durationInFrames: reelDuration(props),
      fps: props.fps,
    })}
  />
);
