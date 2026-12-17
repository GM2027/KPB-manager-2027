/**
 * 가상 리그 전환(2026-12-18) 회귀 테스트
 * - 기본 로스터 구성(외국인 정원·선발 로테이션·군 팀·울산 프로필·해외파·신인 계약금 순위)
 * - 화면 표시 브랜딩 치환 규칙 (세이브·내부 ID 불변)
 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { KBO_TEAMS } from '../../data/kboTeams';
import { buildVerifiedOverseasBaseline } from '../../data/amateurAndOverseasData';
import { applyBrandingText, buildDefaultBrandingRules, setBrandingTextRules } from '../../utils/brandingTextGuard';
import virtualLeague from '../../data/virtualLeague2027.json';

const TEAMS = ['LG', '한화', 'SSG', '삼성', 'NC', 'KT', '롯데', 'KIA', '두산', '키움'] as const;
const ACTIVE = ['1군', '2군', '육성', '부상자명단'];

// 1) 기본 데이터는 가상 리그 생성기 출력
{
  assert.equal((virtualLeague as { isVirtualLeague?: boolean }).isVirtualLeague, true);
  const ids = new Set<string>();
  for (const p of (virtualLeague as { players: { id: string }[] }).players) {
    assert.ok(/^VL-/.test(p.id), p.id);
    assert.ok(!ids.has(p.id), `중복 ID ${p.id}`);
    ids.add(p.id);
  }
  console.log('✓ 가상 리그 기본 데이터 · 고유 ID');
}

// 2) 새 게임 구성
{
  const c = createNewCareer({ teamId: 'LG', gmName: '가상리그', seed: 20271218 });
  for (const t of TEAMS) {
    const ps = Object.values(c.players).filter((p) => p.teamId === t && ACTIVE.includes(p.rosterTier));
    const foreign = ps.filter((p) => p.category === '외국인');
    assert.equal(foreign.length, 3, `${t} 외국인 3명`);
    assert.equal(foreign.filter((p) => p.role === '투수').length, 2, `${t} 외국인 투수 2명`);
    assert.equal(ps.filter((p) => p.category === '아시아쿼터').length, 1, `${t} 아시아쿼터 1명`);
    assert.equal(c.teams[t].rotationOrder.length, 5, `${t} 개막 선발 로테이션 5명`);
    assert.equal(c.teams[t].lineupOrder.length, 9, `${t} 개막 타순 9명`);
  }
  const serving = Object.values(c.players).filter((p) => p.militaryStatus === '복무 중');
  assert.equal(serving.length, 24, '군 팀 복무 선수 24명 (14 + 10)');
  assert.ok(serving.every((p) => p.rosterTier === '대기'));
  const uw = c.ulsanWhales!;
  assert.ok(uw.roster.length >= 40);
  assert.ok(uw.roster.every((p) => p.birthDate && p.handedness && p.heightCm && p.weightKg), '울산 선수 프로필 전원 보유');
  const ranks = c.rookieBonusRankingsBySeason?.[2027] ?? [];
  assert.equal(ranks.length, 10, '2027 신인 계약금 TOP 10');
  assert.ok(ranks.every((r, i) => i === 0 || ranks[i - 1].signingBonusBillion >= r.signingBonusBillion));
  console.log('✓ 외국인 3+1 · 5인 로테이션 · 군 팀 24명 · 울산 프로필 · 신인 계약금 TOP 10');
}

// 3) 가상 해외파 기준선 (결정적)
{
  const a = buildVerifiedOverseasBaseline(2027);
  const b = buildVerifiedOverseasBaseline(2027);
  assert.equal(a.length, 12);
  assert.deepEqual(a.map((p) => p.name), b.map((p) => p.name));
  assert.equal(new Set(a.map((p) => p.permanentId)).size, 12);
  console.log('✓ 가상 해외파 12명 결정적 생성');
}

// 4) 화면 표시 브랜딩 치환
{
  setBrandingTextRules(buildDefaultBrandingRules());
  assert.equal(applyBrandingText('한화 이글스 우승'), `${KBO_TEAMS['한화'].name} 우승`);
  assert.equal(applyBrandingText('2027 KBO 리그 개막'), '2027 KPB 리그 개막');
  assert.equal(applyBrandingText('2027 KBL 리그 개막'), '2027 KPB 리그 개막');
  assert.equal(applyBrandingText('KBL 올스타전'), 'KPB 올스타전');
  assert.equal(applyBrandingText('LG 1R 지명'), `${KBO_TEAMS.LG.shortName} 1R 지명`);
  assert.equal(applyBrandingText('한화는 3연승'), `${KBO_TEAMS['한화'].shortName}는 3연승`);
  assert.equal(applyBrandingText('사직야구장 매진'), `${KBO_TEAMS['롯데'].stadium} 매진`);
  // 영문 단어 일부·한글 합성어는 건드리지 않음
  assert.equal(applyBrandingText('LGBT KTX NCAA'), 'LGBT KTX NCAA');
  assert.equal(applyBrandingText('삼성전자'), '삼성전자');
  // 이미 가상 명칭인 문구는 그대로
  const already = `${KBO_TEAMS.KT.name} · ${KBO_TEAMS.SSG.name}`;
  assert.equal(applyBrandingText(already), already);
  console.log('✓ 브랜딩 치환 규칙');
}

console.log('virtualLeague20261218: ALL PASSED');
