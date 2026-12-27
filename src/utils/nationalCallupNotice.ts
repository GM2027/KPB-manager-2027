import type { CareerSave, NationalTeamEvent, Player } from '../types/kbo';

export interface NationalCallupNoticeRow {
  player: Player;
  position: string;
  rosterGroup?: string;
  isWildcard: boolean;
  fromSangmu: boolean;
  /** 이 라운드까지 정규시즌 결장 (없으면 결장 없음) */
  dutyEndRound: number | null;
}

export interface NationalCallupNoticeData {
  eventId: string;
  tournamentName: string;
  resultTitle: string;
  militaryExemptionGranted: boolean;
  compensationDays: number;
  rows: NationalCallupNoticeRow[];
}

/** 새로 진행된 국제대회 중 우리 구단 선수가 발탁된 대회만 팝업 내용으로 정리 (오래된 대회부터) */
export function buildNationalCallupNotices(career: CareerSave, knownEventIds: Set<string>): NationalCallupNoticeData[] {
  return (career.nationalTeamEvents ?? [])
    .filter((ev) => !knownEventIds.has(ev.id))
    .map((ev: NationalTeamEvent): NationalCallupNoticeData => ({
      eventId: ev.id,
      tournamentName: ev.tournamentName,
      resultTitle: ev.resultTitle,
      militaryExemptionGranted: Boolean(ev.militaryExemptionGranted),
      compensationDays: ev.compensationDaysAwarded ?? 0,
      rows: ev.selectedPlayers
        .filter((s) => s.teamId === career.playerTeamId && career.players[s.playerId])
        .map((s) => {
          const player = career.players[s.playerId];
          const duty = player.nationalTeamDuty;
          return {
            player,
            position: s.position,
            rosterGroup: s.rosterGroup,
            isWildcard: Boolean(s.isWildcard),
            fromSangmu: Boolean(s.fromSangmu),
            dutyEndRound:
              duty && duty.tournamentName === ev.tournamentName && career.gamesPlayed < duty.endRound ? duty.endRound : null,
          };
        }),
    }))
    .filter((n) => n.rows.length > 0)
    .reverse();
}
