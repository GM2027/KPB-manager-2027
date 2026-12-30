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
  /** 발탁 = 소집만 됨 · 결과 = 대회가 끝남 */
  kind: '발탁' | '결과';
  key: string;
  eventId: string;
  tournamentName: string;
  resultTitle: string;
  militaryExemptionGranted: boolean;
  compensationDays: number;
  /** 시즌이 끝난 뒤 열리는 대회 */
  afterSeason: boolean;
  rows: NationalCallupNoticeRow[];
  overseas: NationalOverseasMember[];
}

export type NationalOverseasMember = Omit<NonNullable<NationalTeamEvent['overseasPlayers']>[number], 'id'>;

/** 대표팀에 합류한 해외파 (예전 저장의 대회는 설명 글에 적힌 이름에서 찾음) */
export function getNationalOverseasMembers(ev: NationalTeamEvent): NationalOverseasMember[] {
  if (ev.overseasPlayers) return ev.overseasPlayers;
  const text = ev.summary.match(/해외파 합류: (.+?)(?: \(해외파 병역특례:| · |$)/)?.[1];
  return (text?.split(', ') ?? []).flatMap((x) => {
    const m = x.match(/^(.+?)\((.+)\)$/);
    return m ? [{ name: m[1], clubName: m[2] }] : [];
  });
}

const resultKey = (ev: NationalTeamEvent) => `${ev.id}:result`;

/** 지금까지 알린 것으로 볼 알림 키 (발탁 = 대회 id · 결과 = 'id:result') */
export function nationalNoticeKeys(career: CareerSave): Set<string> {
  return new Set((career.nationalTeamEvents ?? []).flatMap((ev) => (ev.pending ? [ev.id] : [ev.id, resultKey(ev)])));
}

/**
 * 우리 구단 선수가 뽑힌 국제대회의 새 소식만 팝업 내용으로 정리 (오래된 대회부터).
 * 여러 경기를 한 번에 진행해 소집과 결과가 함께 지나갔으면 결과만 알린다.
 */
export function buildNationalCallupNotices(career: CareerSave, knownKeys: Set<string>): NationalCallupNoticeData[] {
  return (career.nationalTeamEvents ?? [])
    .filter((ev) => !knownKeys.has(ev.pending ? ev.id : resultKey(ev)))
    .map((ev): NationalCallupNoticeData => ({
      kind: ev.pending ? '발탁' : '결과',
      key: ev.pending ? ev.id : resultKey(ev),
      eventId: ev.id,
      tournamentName: ev.tournamentName,
      resultTitle: ev.resultTitle,
      militaryExemptionGranted: Boolean(ev.militaryExemptionGranted),
      compensationDays: ev.compensationDaysAwarded ?? 0,
      afterSeason: ev.resultRound === undefined,
      overseas: getNationalOverseasMembers(ev),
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
