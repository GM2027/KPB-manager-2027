/** 테스트용: 해외 구단이 평가하는 최근 3시즌 성적을 만들어 넣는다 */
import { Player } from '../../types/kbo';

export function setThreeSeasonRecord(p: Player, lastSeason: number, level: '최상위' | '좋음' | '부진'): Player {
  const [H, B2, HR] = level === '최상위' ? [175, 35, 35] : level === '좋음' ? [155, 27, 22] : [120, 20, 8];
  const ER = level === '최상위' ? 45 : level === '좋음' ? 60 : 95;
  p.historicalSeasons = [0, 1, 2].map((i) => ({
    season: lastSeason - i,
    playerId: p.id,
    team: p.teamId,
    ...(p.role === '타자'
      ? { G: 144, PA: 570, AB: 500, R: 80, H, B2, B3: 0, HR, RBI: 80, BB: 64, HBP: 6, SO: 90 }
      : { G: 28, W: 12, L: 7, SV: 0, HLD: 0, IP: '170.0', H: 150, HR: 12, BB: 45, SO: 150, R: ER, ER }),
  })) as Player['historicalSeasons'];
  return p;
}
