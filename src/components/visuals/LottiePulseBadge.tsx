import { useEffect, useRef } from 'react';
import lottie from 'lottie-web/build/player/lottie_light';

// Valid Bodymovin/Lottie 5.9 concentric radar pulse JSON (with full bezier i/o handles)
const RADAR_PULSE_LOTTIE = {
  v: '5.9.0',
  fr: 30,
  ip: 0,
  op: 60,
  w: 40,
  h: 40,
  nm: 'PulseRadar',
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: 'OuterRing',
      sr: 1,
      ks: {
        o: {
          a: 1,
          k: [
            { t: 0, s: [95], i: { x: [0.42], y: [1] }, o: { x: [0.16], y: [0] } },
            { t: 54, s: [0] },
          ],
        },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [20, 20, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            {
              t: 0,
              s: [35, 35, 100],
              i: { x: [0.42, 0.42, 0.42], y: [1, 1, 1] },
              o: { x: [0.16, 0.16, 0.16], y: [0, 0, 0] },
            },
            { t: 54, s: [120, 120, 100] },
          ],
        },
      },
      shapes: [
        {
          ty: 'gr',
          nm: 'RingGroup',
          it: [
            {
              ty: 'el',
              d: 1,
              p: { a: 0, k: [0, 0] },
              s: { a: 0, k: [26, 26] },
              nm: 'RingPath',
            },
            {
              ty: 'st',
              c: { a: 0, k: [0, 0.439, 0.953, 1] },
              o: { a: 0, k: 100 },
              w: { a: 0, k: 2.5 },
              lc: 2,
              lj: 2,
              nm: 'RingStroke',
            },
            {
              ty: 'tr',
              p: { a: 0, k: [0, 0] },
              a: { a: 0, k: [0, 0] },
              s: { a: 0, k: [100, 100] },
              r: { a: 0, k: 0 },
              o: { a: 0, k: 100 },
            },
          ],
        },
      ],
      ip: 0,
      op: 60,
      st: 0,
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: 'CoreDot',
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [20, 20, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            {
              t: 0,
              s: [90, 90, 100],
              i: { x: [0.667, 0.667, 0.667], y: [1, 1, 1] },
              o: { x: [0.333, 0.333, 0.333], y: [0, 0, 0] },
            },
            {
              t: 30,
              s: [112, 112, 100],
              i: { x: [0.667, 0.667, 0.667], y: [1, 1, 1] },
              o: { x: [0.333, 0.333, 0.333], y: [0, 0, 0] },
            },
            { t: 60, s: [90, 90, 100] },
          ],
        },
      },
      shapes: [
        {
          ty: 'gr',
          nm: 'DotGroup',
          it: [
            {
              ty: 'el',
              d: 1,
              p: { a: 0, k: [0, 0] },
              s: { a: 0, k: [11, 11] },
              nm: 'DotPath',
            },
            {
              ty: 'fl',
              c: { a: 0, k: [0, 0.439, 0.953, 1] },
              o: { a: 0, k: 100 },
              r: 1,
              nm: 'DotFill',
            },
            {
              ty: 'tr',
              p: { a: 0, k: [0, 0] },
              a: { a: 0, k: [0, 0] },
              s: { a: 0, k: [100, 100] },
              r: { a: 0, k: 0 },
              o: { a: 0, k: 100 },
            },
          ],
        },
      ],
      ip: 0,
      op: 60,
      st: 0,
    },
  ],
};

interface LottiePulseBadgeProps {
  disabled?: boolean;
}

export default function LottiePulseBadge({ disabled = false }: LottiePulseBadgeProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (disabled || !hostRef.current) return;
    const anim = lottie.loadAnimation({
      container: hostRef.current,
      renderer: 'svg',
      loop: true,
      autoplay: true,
      animationData: RADAR_PULSE_LOTTIE,
    });
    return () => {
      anim.destroy();
    };
  }, [disabled]);

  if (disabled) {
    return (
      <span
        aria-hidden
        className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--accent)]"
      />
    );
  }

  return <div ref={hostRef} className="h-6 w-6 shrink-0" aria-hidden />;
}
