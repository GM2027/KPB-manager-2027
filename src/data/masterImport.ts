import { CareerSave } from '../types/kbo';
import { createNewCareer } from './newGameTemplate';

/**
 * 보존 마스터 커리어 (career_hanwha_v46030_master)
 * - 가상 리그 전환(2026-12-18)으로 실제 선수·경기 기록 기반 마스터 데이터는 저장소에서 분리(개인 백업)
 * - 같은 ID·불러오기 경로를 유지하되, 독립 생성된 가상 리그 기본 로스터로 한화 구단 커리어를 만듭니다.
 */
export function createPreservedHanwhaCareer(): CareerSave {
  const career = createNewCareer({ teamId: '한화', seed: 460300, skipPreGameEditor: true });
  career.careerId = 'career_hanwha_v46030_master';
  career.label = '보존 마스터 · 가상 리그 2027';
  career.isPreservedMaster = true;
  return career;
}