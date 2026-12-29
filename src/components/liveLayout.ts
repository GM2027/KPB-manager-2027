import { useEffect, useState } from 'react';

/** 경기 화면 배치 — 창 크기만으로 정한다 (경기 진행과 무관) */
export interface LiveLayout {
  /** 중계 화면과 정보 패널을 좌우로 나눔 (아니면 위아래) */
  split: boolean;
  /** 세로가 아주 낮음 (휴대전화 가로 화면) */
  short: boolean;
  /** 중계 화면 아래에 투수·타자 정보 줄을 둘 자리가 있음 */
  strip: boolean;
  /** 진행 버튼과 작전 버튼이 한 줄에 들어감 */
  oneRowDock: boolean;
}

export function computeLiveLayout(w: number, h: number): LiveLayout {
  const split = w >= 1024 ? w > h * 0.9 : w >= 560 && w > h;
  const short = h < 520;
  return { split, short, strip: !short && (split || w >= 768), oneRowDock: short || (split && w >= 1800) };
}

const read = () => (typeof window === 'undefined' ? computeLiveLayout(1280, 720) : computeLiveLayout(window.innerWidth, window.innerHeight));

export function useLiveLayout(): LiveLayout {
  const [layout, setLayout] = useState(read);
  useEffect(() => {
    const on = () =>
      setLayout((prev) => {
        const next = read();
        return (Object.keys(next) as (keyof LiveLayout)[]).every((k) => next[k] === prev[k]) ? prev : next;
      });
    on();
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('orientationchange', on);
    };
  }, []);
  return layout;
}
