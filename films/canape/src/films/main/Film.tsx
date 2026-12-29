// The finished film: the 3D picture (rendered by scripts/render.mjs), the title, the captions and the mix.
import React from 'react';
import { AbsoluteFill, Audio, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { fonts } from '../../kit';
import { CAPTIONS } from './captions';
import { CUTS } from './timeline';

export const duration = 2364;
export const JOINS = CUTS.map((s) => ({ at: Math.round(s * 30), len: 1 }));
const INK = '#fff6e6';
const shade = '0 2px 3px rgba(8,14,26,.55), 0 0 22px rgba(8,14,26,.62), 0 0 60px rgba(8,14,26,.42)';
const ease = (p: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);

const Title: React.FC = () => {
  const t = useCurrentFrame() / 30;
  if (t >= 3.55) return null;
  const lines: [string, number, number][] = [
    ['Ce que ressent ton partenaire', 70, 660],
    ['quand tu passes moins de temps avec lui', 48, 560],
  ];
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 212, textAlign: 'center', fontFamily: fonts.inter, letterSpacing: '-0.022em', color: INK, textShadow: shade }}>
      {lines.map(([l, size, weight], i) => {
        const p = ease((t + 0.34 - i * 0.12) / 0.36);
        return (
          <div key={l} style={{ overflow: 'hidden', fontSize: size, fontWeight: weight, lineHeight: 1.3 }}>
            <div style={{ transform: `translateY(${(1 - p) * 70}px)` }}>{l}</div>
          </div>
        );
      })}
    </div>
  );
};

const Captions: React.FC = () => {
  const t = useCurrentFrame() / 30;
  const c = CAPTIONS.find((x) => t >= x.from - 0.04 && t < x.to);
  if (!c) return null;
  const last = c === CAPTIONS[CAPTIONS.length - 1];
  return (
    <div style={{ position: 'absolute', left: 80, right: 80, top: 1440, transform: 'translateY(-50%)', textAlign: 'center', fontFamily: fonts.inter, fontWeight: 640, fontSize: last ? 88 : 63, lineHeight: 1.2, letterSpacing: '-0.018em', color: INK, textShadow: shade }}>
      {c.lines.map((l, i) => (
        <div key={i} style={{ whiteSpace: 'nowrap' }}>
          {l.map((w, k) => {
            const p = ease((t - w.t + 0.05) / 0.12);
            return (
              <React.Fragment key={k}>
                <span style={{ display: 'inline-block', opacity: p, transform: `translateY(${(1 - p) * 9}px)` }}>{w.w}</span>
                {k < l.length - 1 ? ' ' : ''}
              </React.Fragment>
            );
          })}
        </div>
      ))}
    </div>
  );
};

export const Film: React.FC<{ sound?: boolean }> = ({ sound = true }) => {
  const { width } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: '#16283a' }}>
      <OffthreadVideo src={staticFile('picture.mp4')} muted style={{ width, height: '100%' }} />
      <Title />
      <Captions />
      {sound ? <Audio src={staticFile('audio/mix.wav')} /> : null}
    </AbsoluteFill>
  );
};
