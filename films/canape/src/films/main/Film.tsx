// The finished film: the 3D picture (rendered by scripts/render.mjs) and the mix. No words on screen.
import React from 'react';
import { AbsoluteFill, Audio, OffthreadVideo, staticFile, useVideoConfig } from 'remotion';
import { CUTS, FRAMES } from './timeline';

export const duration = FRAMES;
export const JOINS = CUTS.map((s) => ({ at: Math.round(s * 30), len: 1 }));

export const Film: React.FC<{ sound?: boolean }> = ({ sound = true }) => {
  const { width } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: '#16283a' }}>
      <OffthreadVideo src={staticFile('picture.mp4')} muted style={{ width, height: '100%' }} />
      {sound ? <Audio src={staticFile('audio/mix.wav')} /> : null}
    </AbsoluteFill>
  );
};
