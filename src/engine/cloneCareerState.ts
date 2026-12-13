import { CareerSave } from '../types/kbo';

/**
 * 커리어 전체 복사 (진행 중 상태 변경용).
 * 끝난 경기 기록은 이후 수정되지 않으므로 배열만 새로 만들고 각 경기 객체는 공유합니다.
 * 시즌 후반에는 경기 기록이 세이브의 절반 가까이를 차지해 매번 깊은 복사를 하면 화면이 멈춥니다.
 */
export function cloneCareerState<T extends Pick<CareerSave, 'gamesLedger'>>(career: T): T {
  const ledger = career.gamesLedger;
  if (!Array.isArray(ledger)) return structuredClone(career);
  const next = structuredClone({ ...career, gamesLedger: [] }) as T;
  next.gamesLedger = [...ledger];
  return next;
}
