import { CareerSave, Player } from '../types/kbo';

/** 잔여 연수는 남아 있는데 종료 시즌 표기가 이미 지난 계약을 잔여 연수 기준으로 맞춤 (기간·금액은 그대로) */
export function syncContractEndSeasonInPlace(p: Player, season: number): void {
  const ct = p.contract;
  if (!ct || ct.status !== '확정' || !(ct.yearsRemaining >= 1) || ct.endSeason === undefined || ct.endSeason >= season) return;
  ct.endSeason = season + ct.yearsRemaining - 1;
  ct.startSeason = ct.endSeason - Math.max(ct.years ?? 1, ct.yearsRemaining) + 1;
}

export function syncCareerContractEndSeasonsInPlace(career: CareerSave): void {
  for (const p of Object.values(career.players)) {
    if (p.rosterTier === '1군' || p.rosterTier === '2군' || p.rosterTier === '육성' || p.rosterTier === '대기') {
      syncContractEndSeasonInPlace(p, career.season);
    }
  }
}
