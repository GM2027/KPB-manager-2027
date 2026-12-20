import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  INITIAL_MLB_EXPORTS,
  syncMlbExportsWithOverseasInPlace,
} from '../franchiseSystems';
import { applyRosterPatchToCareerInPlace, RosterPatchPackage } from '../rosterPatchEngine';

// 1. 로스터 패치로 해외파 4인 개명 후 동기화해도 절대 8명으로 중복 생성되지 않음
{
  const career = createNewCareer({ teamId: '한화', gmName: '패치중복검증', seed: 20270810 });
  const patch: RosterPatchPackage = {
    schemaVersion: 1,
    meta: {
      name: '해외파 실명 패치',
      version: '1.0',
      installedAt: '2027-03-01T00:00:00Z',
      fileSizeBytes: 1024,
      teamOverrideCount: 0,
      playerEntryCount: 0,
      coachEntryCount: 0,
      logoCount: 0,
      portraitCount: 0,
    } as RosterPatchPackage['meta'],
    teams: {},
    players: [],
    overseasPlayers: [
      { permanentId: 'KBO-OVR-0001', matchName: '이정휘', name: '이정후' },
      { permanentId: 'KBO-OVR-0002', matchName: '김하승', name: '김하성' },
      { permanentId: 'KBO-OVR-0003', matchName: '김혜승', name: '김혜성' },
      { permanentId: 'KBO-OVR-0009', matchName: '송성민', name: '송성문' },
    ],
    coaches: [],
    clubLogos: {},
    portraits: {},
  };

  applyRosterPatchToCareerInPlace(career, patch);
  // 시즌 중 반복 호출되는 동기화 재실행
  syncMlbExportsWithOverseasInPlace(career, '2027-08-10');

  const names = (career.mlbExports ?? []).map((e) => e.playerName).sort();
  assert.deepEqual(
    names,
    ['김하성', '김혜성', '송성문', '이정후'],
    `Expected exactly 4 renamed MLB exports without virtual duplicates, got: ${names.join(', ')}`
  );
}

// 2. 이미 8명(가상명 4 + 실명 4)으로 중복된 기존 세이브도 동기화 1회로 즉시 4명으로 자동 복구
{
  const career = createNewCareer({ teamId: '한화', gmName: '기존세이브복구', seed: 20270811 });
  const ovList = career.amateurAndOverseas!.overseasPlayers;
  const renameMap: Record<string, string> = {
    'KBO-OVR-0001': '이정후',
    'KBO-OVR-0002': '김하성',
    'KBO-OVR-0003': '김혜성',
    'KBO-OVR-0009': '송성문',
  };
  for (const ov of ovList) {
    if (renameMap[ov.permanentId]) ov.name = renameMap[ov.permanentId];
  }

  // 기존 버그로 생긴 8명 중복 상태 재현 (구버전 permanentId 누락된 INITIAL_MLB_EXPORTS + mlb-sync-* 4건)
  career.mlbExports = [
    ...INITIAL_MLB_EXPORTS.map((m) => {
      const { permanentId: _omit, ...legacy } = m;
      return legacy;
    }),
    ...Object.entries(renameMap).map(([permId, realName]) => ({
      id: `mlb-sync-${permId}`,
      playerName: realName,
      fromKboTeamId: '키움' as const,
      position: 'CF' as const,
      role: '타자' as const,
      mlbTeam: '샌프란시스코 자이언츠',
      seasonExported: 2024,
      contractYears: 3,
      guaranteedUsdMillions: 56.5,
      status: '메이저리그 로스터' as const,
      latestStatLine: 'MLB 108G',
      lastUpdatedDate: '2027-08-07',
      mlbGames: 108,
      exportRoute: '포스팅' as const,
    })),
  ];
  assert.equal(career.mlbExports.length, 8);

  syncMlbExportsWithOverseasInPlace(career, '2027-08-10');

  const healedNames = career.mlbExports.map((e) => e.playerName).sort();
  assert.deepEqual(
    healedNames,
    ['김하성', '김혜성', '송성문', '이정후'],
    `Legacy duplicated 8-entry save must self-heal to 4 real names, got: ${healedNames.join(', ')}`
  );
}

console.log('mlbExportsRosterPatchDedup.test.ts: ALL PASSED');
