/**
 * 3D 중계 — 선수 1명이 입을 유니폼 한 벌 결정 (순수 함수)
 *
 * 입력은 경기 스냅샷의 소속 구단·홈/원정·선수(이름·등번호)뿐이다.
 * 선수가 트레이드·FA 로 옮기면 새 구단 경기의 스냅샷에 새 소속·새 등번호로 들어오므로
 * 여기서 따로 저장하는 값 없이 항상 현재 소속 구단 유니폼이 된다.
 */
import { KBO_TEAMS } from '../data/kboTeams';
import type { TeamId } from '../types/kbo';
import { getCustomTeamLogo } from '../utils/customTeamLogoRegistry';
import { isTeamNameCustomized } from '../utils/customTeamNameRegistry';
import { buildDefaultExpansionLogoDataUrl, getActiveExpansionProfile } from '../utils/expansionClubRegistry';
import { UMPIRE_TEXTURE_URL, foreignUniformUrl, uniformLettering, uniformTextureUrl, type UniformLettering } from './assetRegistry';
import type { Live3DBody, Live3DPerson, Live3DTeamLook } from './types';
import { UMPIRE_DESIGN, uniformDesignFor, type UniformDesign } from './uniformDesigns';

export interface UniformKit {
  /** 모듈형 모델용 새 디자인 */
  design: UniformDesign;
  /** 일체형 모델(모듈형 파일을 못 불러온 경우·외국인 전용 체형)용 텍스처와 글자색 */
  textureUrl: string;
  lettering: UniformLettering;
  /** 등에 새길 이름·번호 (심판 = null) */
  back: { name: string; number: number | null } | null;
  /** 소매 구단 로고 후보 (앞에서부터 열리는 것을 사용 · 심판 = 빈 배열) */
  logoUrls: string[];
  /** 로고를 바꾼 구단·창단 구단 → 모자에도 머리글자 대신 그 로고 */
  customLogo: boolean;
}

/** 현재 적용 중인 구단 로고 (로스터 패치·에디터 로고 → 창단 구단 로고 → 기본 로고). 기본 로고는 게임 안 파일만 사용 */
export function teamLogoUrls(teamId: string): string[] {
  const id = teamId as TeamId;
  const out: (string | undefined)[] = [getCustomTeamLogo(id)];
  if (teamId === '신생') {
    const prof = getActiveExpansionProfile();
    if (prof) out.push(prof.assets?.mainLogoUrl?.trim(), buildDefaultExpansionLogoDataUrl(prof, 'main'));
  }
  out.push(...(KBO_TEAMS[id]?.logoUrls ?? []).filter((u) => u.startsWith('/')));
  return out.filter((u): u is string => Boolean(u));
}

export function resolveUniformKit(o: {
  team: Live3DTeamLook | null;
  isHome: boolean;
  person: Live3DPerson | null | undefined;
  umpire?: boolean;
  /** 외국인 전용 체형 모델을 쓰는 경우 (해당 모델 전용 텍스처 · 흰 바탕 남색 글자) */
  body?: Live3DBody | null;
}): UniformKit {
  if (o.umpire || !o.team) {
    return { design: UMPIRE_DESIGN, textureUrl: UMPIRE_TEXTURE_URL, lettering: UMPIRE_DESIGN.number, back: null, logoUrls: [], customLogo: false };
  }
  const { teamId, shortName, primary, secondary } = o.team;
  const foreignUrl = o.body ? foreignUniformUrl(teamId, o.body) : null;
  return {
    design: uniformDesignFor({ teamId, isHome: o.isHome, shortName, primary, secondary, customName: isTeamNameCustomized(teamId as TeamId) }),
    textureUrl: foreignUrl ?? uniformTextureUrl(teamId, o.isHome),
    lettering: foreignUrl ? { fill: '#1d2d5c', stroke: '#c7a86a' } : uniformLettering(teamId, o.isHome, primary),
    back: o.person ? { name: o.person.name, number: o.person.number } : null,
    logoUrls: teamLogoUrls(teamId),
    customLogo: Boolean(getCustomTeamLogo(teamId as TeamId)) || (teamId === '신생' && Boolean(getActiveExpansionProfile())),
  };
}
