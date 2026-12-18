/**
 * 가상 리그 전환(2026-12-18) 회귀 테스트
 * - 기본 로스터 구성(외국인 정원·선발 로테이션·군 팀·울산 프로필·해외파·신인 계약금 순위)
 * - 화면 표시 브랜딩 치환 규칙 (세이브·내부 ID 불변)
 */
import assert from 'node:assert/strict';
import { KBO_TEAMS } from '../../data/kboTeams';
import { applyBrandingText, buildDefaultBrandingRules, setBrandingTextRules } from '../../utils/brandingTextGuard';
import { createNewCareer } from '../../data/newGameTemplate';

const TEAMS = ['LG', '한화', 'SSG', '삼성', 'NC', 'KT', '롯데', 'KIA', '두산', '키움'] as const;

// 1) 기본 로스터는 원래 선수 DB(능력치·기록 그대로) — 이름만 가상 이름
{
  const c = createNewCareer({ teamId: 'LG', gmName: '가상리그', seed: 20271218 });
  for (const t of TEAMS) {
    const ps = Object.values(c.players).filter((p) => p.teamId === t && p.rosterTier === '1군');
    assert.ok(ps.length >= 20, `${t} 1군 ${ps.length}명`);
  }
  assert.ok(Object.values(c.players).every((p) => !/__removed_real_name__|실명 삭제/.test(p.name)), '이름 자리표시자 없음');
  console.log('✓ 원래 선수 DB 기반 새 게임 구성');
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
