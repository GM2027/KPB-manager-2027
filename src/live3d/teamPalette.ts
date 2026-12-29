/** 구단마다 겹치지 않는 축포·색종이 색 (표시 전용). 대표색이 비슷한 구단도 구별되도록 짝이 되는 색까지 정해 둠 */
import * as THREE from 'three';
import type { Live3DTeamLook } from './types';

/** 구단 → [기본 대표색, 주 색, 짝 색] — 대표색을 바꿔 쓰는 구단은 바꾼 색을 따름 */
export const TEAM_FIREWORKS: Record<string, readonly [string, string, string]> = {
  LG: ['#8E1B2E', '#ff2458', '#e6ebf5'],
  한화: ['#F26A1B', '#ff7a14', '#ffd66e'],
  SSG: ['#C8102E', '#ff2f3c', '#4f82ff'],
  삼성: ['#1C4FA8', '#1f7bff', '#ffffff'],
  NC: ['#13254D', '#18c9c4', '#dcb468'],
  KT: ['#1A1A1A', '#f5f7ff', '#ff4040'],
  롯데: ['#13254D', '#58b9ff', '#ff8340'],
  KIA: ['#C8102E', '#ff2020', '#ffe23c'],
  두산: ['#16244A', '#5563ff', '#cfd8ff'],
  키움: ['#7A1F33', '#e0357f', '#ffbe96'],
};

/** 밤하늘에서도 보이게 밝기를 올린 색 (무채색이면 은색) */
function bright(hex: string): string {
  const c = new THREE.Color(hex);
  const h = { h: 0, s: 0, l: 0 };
  c.getHSL(h);
  if (h.s < 0.15) return '#e8ecf5';
  return `#${c.setHSL(h.h, Math.max(0.75, h.s), Math.min(0.68, Math.max(0.55, h.l))).getHexString()}`;
}

export function fireworkColors(team: Pick<Live3DTeamLook, 'teamId' | 'primary' | 'secondary'>): [string, string] {
  const own = TEAM_FIREWORKS[team.teamId];
  if (own && own[0].toLowerCase() === team.primary.toLowerCase()) return [own[1], own[2]];
  const a = bright(team.primary);
  const b = bright(team.secondary);
  return [a, a === b ? '#ffffff' : b];
}

/** 우승 그래픽: 흰빛 → 옅은 대표색으로 번지는 연한 그라데이션 · 글씨는 진한 대표색(ink) */
export function championColors(team: Pick<Live3DTeamLook, 'primary'>): { gradient: string; accent: string; ink: string } {
  const base = new THREE.Color(team.primary);
  const h = base.getHSL({ h: 0, s: 0, l: 0 });
  const at = (l: number, s = h.s) => `#${new THREE.Color().setHSL(h.h, s, l).getHexString()}`;
  const tint = Math.min(0.85, h.s);
  return {
    gradient: `linear-gradient(100deg, #ffffff 0%, ${at(0.92, tint)} 40%, ${at(0.72, tint)} 100%)`,
    accent: `#${base.getHexString()}`,
    ink: at(Math.min(0.2, h.l)),
  };
}
