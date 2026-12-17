// 가상 리그 기본 로스터 생성기
// - 실제 선수 개인 정보를 전혀 읽지 않는다. leagueProfile.json(구단별 그룹 인원·능력치 분위수, 리그 연령 분위수)만 사용
// - 이름·생년월일·신장·체중·학교·등번호·능력치·기록을 시드 난수로 독립 생성 (실제 선수와 1:1 대응 없음)
// - 선택 인자 --block <json>: 생성 이름과 겹치면 안 되는 이름 목록(로컬 전용, 저장소에 포함하지 않음)
// 사용: node scripts/virtual-league/generateVirtualLeague.mjs [--seed 2027] [--block names.json] [--out src/data/virtualLeague2027.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : d;
};
const SEED = Number(arg('--seed', '2027'));
const OUT = arg('--out', path.join(here, '../../src/data/virtualLeague2027.json'));
const BLOCK = arg('--block', null);
const profile = JSON.parse(fs.readFileSync(path.join(here, 'leagueProfile.json'), 'utf8'));
const blocked = new Set(BLOCK ? JSON.parse(fs.readFileSync(BLOCK, 'utf8')) : []);

let s = SEED >>> 0;
const rnd = () => {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const gauss = () => {
  let u = 0;
  for (let i = 0; i < 6; i++) u += rnd();
  return (u - 3) / Math.sqrt(0.5);
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));
const weighted = (pairs) => {
  const tot = pairs.reduce((a, p) => a + p[1], 0);
  let r = rnd() * tot;
  for (const [v, w] of pairs) if ((r -= w) <= 0) return v;
  return pairs[pairs.length - 1][0];
};
// 분위수 표본 [min,p10,p25,p50,p75,p90,max]에서 연속 보간 추출
const fromQ = (q) => {
  if (!q || !q.length) return null;
  const ts = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
  const u = rnd();
  for (let i = 1; i < ts.length; i++) if (u <= ts[i]) return q[i - 1] + ((u - ts[i - 1]) / (ts[i] - ts[i - 1])) * (q[i] - q[i - 1]);
  return q[q.length - 1];
};

// ── 이름 ─────────────────────────────────────────────
const SURNAMES = [
  ['김', 21], ['이', 15], ['박', 8], ['최', 5], ['정', 5], ['강', 2.5], ['조', 2.5], ['윤', 2], ['장', 2], ['임', 2], ['한', 1.5], ['오', 1.5],
  ['서', 1.5], ['신', 1.5], ['권', 1.5], ['황', 1.2], ['안', 1.2], ['송', 1.2], ['전', 1], ['홍', 1], ['유', 1], ['고', 1], ['문', 0.9],
  ['양', 0.9], ['손', 0.9], ['배', 0.8], ['백', 0.8], ['허', 0.7], ['남', 0.6], ['심', 0.6], ['노', 0.6], ['하', 0.5], ['곽', 0.4], ['성', 0.5],
  ['차', 0.5], ['주', 0.5], ['우', 0.4], ['구', 0.4], ['민', 0.4], ['진', 0.4], ['나', 0.3], ['지', 0.3], ['엄', 0.3], ['채', 0.3], ['원', 0.3],
  ['천', 0.3], ['방', 0.3], ['공', 0.2], ['현', 0.2], ['함', 0.2], ['변', 0.2], ['염', 0.2], ['여', 0.2], ['추', 0.2], ['도', 0.2], ['석', 0.2],
  ['선', 0.2], ['설', 0.1], ['길', 0.1], ['표', 0.1], ['명', 0.1], ['반', 0.1], ['금', 0.1], ['옥', 0.1], ['인', 0.1], ['탁', 0.1], ['국', 0.1],
];
const G1 = '민서지현준도우성재승태동정영상진시건하윤은예수원유주한형석규범찬혁호훈경기용철종대세인선효강나다로결겸휘담솔율'.split('');
const G2 = '민서준현우호진혁훈수석원영성빈재규찬율환결겸윤기철종범형섭웅완엽운하태후건열식근오한교락'.split('');
const usedNames = new Set();
const unique = (make) => {
  for (let i = 0; i < 400; i++) {
    const n = make();
    if (!blocked.has(n) && !usedNames.has(n)) {
      usedNames.add(n);
      return n;
    }
  }
  throw new Error('이름 생성 실패');
};
const koreanName = () =>
  unique(() => {
    const a = pick(G1);
    let b = pick(G2);
    while (b === a) b = pick(G2);
    return weighted(SURNAMES) + a + b;
  });
// 외국인: 흔치 않은 조합의 가상 성(姓) — 표기는 성만 사용 (기존 화면 규칙)
const F_SURNAME_A = ['하트', '브룩', '캘러', '펜', '하그', '로스', '손다', '스톤', '캐스', '엘리', '포트', '랭', '메리', '애버', '칼', '위트', '오스', '몬타', '세풀', '카르', '이바', '오캄', '비야', '에스칼', '페냐', '홀', '크레', '애시', '덴', '말로', '웰', '피츠', '베일', '그레이', '노스', '설리', '킨', '맥클', '던', '리드'];
const F_SURNAME_B = ['웰', '필드', '웨이', '윅', '로브', '웰스', '이크', '브리지', '턴', '스턴', '너', '포드', '웨더', '내시', '라일', '모어', '랜더', '녜스', '베다', '데나스', '라', '포', '레알', '란테', '로사', '데인', '스트', '번', '튼', '리', '즐리', '윈', '버그', '슨', '먼', '켈', '로우'];
const foreignName = () => unique(() => pick(F_SURNAME_A) + pick(F_SURNAME_B));
const JP_A = ['카미', '아사', '미즈', '키리', '오노', '하야', '츠키', '나루', '히이', '모리', '사쿠', '유키'];
const JP_B = ['시로', '쿠라', '하라', '타니', '데라', '세', '시마', '라기', '조노', '노스케', '미야', '나가'];
const jpName = () => unique(() => pick(JP_A) + pick(JP_B));
const TW_A = ['쉬', '라이', '차이', '셰', '뤄', '펑', '쑤', '왕', '훙'];
const TW_B = ['즈하오', '위청', '쥔웨이', '천위', '보한', '지룽', '쯔양', '이판', '구이'];
const twName = () => unique(() => pick(TW_A) + pick(TW_B));

const SCHOOLS_H = ['한빛고', '청솔고', '새벽고', '푸른숲고', '은하고', '바다고', '단풍고', '솔뫼고', '가람고', '누리고', '한결고', '미르고', '다온고', '하늘빛고', '별빛고', '들꽃고', '샛별고', '도담고', '한울고', '온새미고'];
const SCHOOLS_U = ['한빛대', '청솔대', '누리대', '가람대', '미르대', '한결대'];
const FOREIGN_CLUB = ['미국 마이너리그 (트리플A)', '미국 마이너리그 (더블A)', '미국 독립리그', '멕시코 리그', '도미니카 윈터리그', '호주 프로리그'];

// ── 능력치 ───────────────────────────────────────────
const batterRatings = (ovr, pos, age) => {
  const arche = pick(['contact', 'power', 'speed', 'balanced', 'defense']);
  const off = { contact: 0, power: 0, speed: 0, fielding: 0, arm: 0, discipline: 0 };
  if (arche === 'contact') Object.assign(off, { contact: 7, power: -6, discipline: 3 });
  if (arche === 'power') Object.assign(off, { power: 9, contact: -4, speed: -5, discipline: -2 });
  if (arche === 'speed') Object.assign(off, { speed: 10, power: -7, contact: 2 });
  if (arche === 'defense') Object.assign(off, { fielding: 8, arm: 5, power: -5 });
  if (pos === 'C') Object.assign(off, { arm: off.arm + 4, speed: off.speed - 8 });
  if (pos === 'SS' || pos === 'CF') off.speed += 3;
  if (pos === '1B') Object.assign(off, { power: off.power + 3, fielding: off.fielding - 3 });
  const r = (o, sd = 5) => clamp(ovr + o + gauss() * sd, 20, 99);
  const contact = r(off.contact);
  const power = r(off.power);
  const discipline = r(off.discipline);
  const avoid_k = r(Math.round(off.contact / 2));
  const speed = clamp(ovr + off.speed - Math.max(0, age - 30) * 1.2 + gauss() * 6, 20, 99);
  return {
    contact, power, discipline, avoid_k,
    steal_production: clamp(speed - 8 + gauss() * 6, 15, 99),
    availability: clamp(70 + gauss() * 10 - Math.max(0, age - 32) * 1.5, 30, 99),
    fielding: r(off.fielding, 6),
    arm: r(off.arm, 6),
    speed,
    injury_resistance: clamp(68 + gauss() * 10 - Math.max(0, age - 31) * 1.2, 30, 99),
    overall_offense: clamp((contact + power + discipline + avoid_k) / 4, 20, 99),
  };
};
const pitcherRatings = (ovr, role, age) => {
  const r = (o, sd = 5) => clamp(ovr + o + gauss() * sd, 20, 99);
  const stuffBias = pick([5, 2, 0, -2]);
  const stuff = r(stuffBias);
  const control = r(-stuffBias);
  return {
    stuff, control,
    hr_prevention: r(0),
    stamina_proxy: role === 'SP' ? clamp(70 + gauss() * 7, 52, 92) : clamp(45 + gauss() * 7, 30, 62),
    run_prevention: r(1, 3),
    traffic_control: r(0),
    clutch: r(0, 7),
    injury_resistance: clamp(66 + gauss() * 10 - Math.max(0, age - 31) * 1.2, 30, 99),
    overall_pitching: ovr,
  };
};

// ── 통산 기록 (능력치와 연동된 가상 시즌 기록) ───────────
const ipStr = (outs) => (outs % 3 ? `${Math.floor(outs / 3)} ${outs % 3}/3` : `${outs / 3}`);
const batterSeason = (season, team, ovr, regular) => {
  const PA = regular ? ri(380, 600) : ri(20, 230);
  const G = Math.min(144, Math.max(5, Math.round(PA / (regular ? 4.1 : 3.2))));
  const BB = Math.round(PA * (0.06 + (ovr - 50) * 0.0011 + rnd() * 0.03));
  const AB = PA - BB - ri(2, 8);
  const avg = Math.max(0.17, Math.min(0.35, 0.235 + (ovr - 55) * 0.0022 + gauss() * 0.018));
  const H = Math.round(AB * avg);
  const HR = Math.max(0, Math.round(AB * Math.max(0.004, (ovr - 48) * 0.0011 + gauss() * 0.008)));
  const B2 = Math.round(H * (0.15 + rnd() * 0.06));
  const B3 = Math.round(H * rnd() * 0.025);
  const SO = Math.round(PA * (0.16 + rnd() * 0.08));
  const OBP = (H + BB) / Math.max(1, AB + BB);
  const SLG = (H + B2 + 2 * B3 + 3 * HR) / Math.max(1, AB);
  return {
    season, team, G, PA, AB, R: Math.round(H * 0.55 + BB * 0.3), H, B2, B3, HR, RBI: Math.round(HR * 3 + H * 0.28), SB: ri(0, 12), BB, SO,
    AVG: +(H / Math.max(1, AB)).toFixed(3), OBP: +OBP.toFixed(3), SLG: +SLG.toFixed(3), OPS: +(OBP + SLG).toFixed(3),
  };
};
const pitcherSeason = (season, team, ovr, role, regular) => {
  const sp = role === 'SP';
  const G = sp ? ri(regular ? 22 : 4, regular ? 30 : 15) : ri(regular ? 45 : 8, regular ? 70 : 35);
  const outs = sp ? G * ri(14, 18) : G * ri(2, 4);
  const era = Math.max(1.4, Math.min(8.5, 5.4 - (ovr - 50) * 0.075 + gauss() * 0.55));
  const ER = Math.round((era * outs) / 27);
  const H = Math.round((outs / 3) * (0.95 + (60 - ovr) * 0.006 + rnd() * 0.15));
  const BB = Math.round((outs / 3) * (0.3 + (60 - ovr) * 0.004 + rnd() * 0.1));
  const SO = Math.round((outs / 3) * (0.65 + (ovr - 50) * 0.008 + rnd() * 0.15));
  const W = sp ? Math.round(G * (0.25 + (ovr - 55) * 0.006 + rnd() * 0.1)) : ri(0, 5);
  return {
    season, team, G, ERA: +((ER * 27) / Math.max(1, outs)).toFixed(2), W: Math.max(0, W), L: Math.max(0, Math.round(G * (sp ? 0.3 : 0.06)) - (ovr > 70 ? 2 : 0)),
    SV: role === 'CL' && regular ? ri(15, 38) : 0, HLD: !sp && role !== 'CL' && regular ? ri(0, 24) : 0,
    IP: ipStr(outs), H, HR: Math.round(outs / 3 / ri(9, 16)), BB, SO, R: ER + ri(0, 6), ER,
    WHIP: +((H + BB) / Math.max(0.33, outs / 3)).toFixed(2),
  };
};

// ── 구단별 생성 ─────────────────────────────────────
const TEAM_CODES = ['LG', 'HH', 'SSG', 'SS', 'NC', 'KT', 'LT', 'HT', 'OB', 'WO'];
const IF_ROT = ['SS', '2B', '3B', '1B'];
const OF_ROT = ['CF', 'LF', 'RF'];
const players = [];
let draftOrder = 0;

const birth = (age) => {
  const y = 2027 - age;
  const m = ri(1, 12);
  const d = ri(1, 28);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};
const leagueAge = (g) => {
  const L = profile.league;
  const key = g.startsWith('rookie') ? null : g.startsWith('foreign') ? g : g.startsWith('asia') ? 'asia_P' : ['SP', 'RP', 'CL'].includes(g) ? 'P' : g;
  if (!key) return weighted([[19, 82], [20, 3], [23, 15]]);
  return clamp(fromQ(L[key]?.age ?? L.P.age), 19, 41);
};
const gapFor = (age) => {
  if (age <= 21) return clamp(12 + rnd() * 18, 6, 32);
  if (age <= 24) return clamp(5 + rnd() * 12, 2, 20);
  if (age <= 27) return clamp(rnd() * 7, 0, 10);
  return clamp(rnd() * 2, 0, 2);
};

for (const code of TEAM_CODES) {
  const t = profile.teams[code];
  const jerseys = new Set();
  const jersey = (pitcher) => {
    for (let i = 0; i < 300; i++) {
      const n = pitcher ? weighted([[ri(11, 69), 7], [ri(1, 99), 3]]) : weighted([[ri(1, 59), 7], [ri(1, 99), 3]]);
      if (!jerseys.has(n) && n > 0 && n < 100) {
        jerseys.add(n);
        return String(n);
      }
    }
    return null;
  };
  let idx = 0;
  let ifI = ri(0, 3);
  let ofI = ri(0, 2);
  const rookieRounds = [];
  // 리그 규정(외국인 3명: 투수 2 · 타자 1) 고정 — 집계 원본의 구단별 편차는 따르지 않음
  const FOREIGN_FIXED = { foreign_P: 2, foreign_B: 1 };
  const groups = { ...t.groups };
  for (const [g, n] of Object.entries(FOREIGN_FIXED)) {
    const src = groups[g] ?? profile.teams.LG.groups[g];
    groups[g] = { ...src, n };
  }
  for (const [g, spec] of Object.entries(groups)) {
    const isP = ['SP', 'RP', 'CL', 'foreign_P', 'asia_P', 'rookie_P'].includes(g);
    for (let k = 0; k < spec.n; k++) {
      idx++;
      const isRookie = g.startsWith('rookie');
      const foreignSlot = g.startsWith('foreign') ? 'foreign' : g.startsWith('asia') ? 'asia' : null;
      const age = leagueAge(g);
      // 구단 전력 균형: 같은 구단·같은 그룹 분위수에서 독립 추출 + 흔들림
      const ovr = clamp(fromQ(spec.ovr) + gauss() * 2.5, 30, 94);
      const gap = isRookie ? clamp(fromQ(profile.league[g]?.gap ?? [20, 22, 24, 26, 28, 30, 32]), 12, 34) : foreignSlot ? ri(0, 3) : gapFor(age);
      const pot = clamp(ovr + gap, ovr, 99);
      let position;
      let primary;
      let pitchRole;
      if (isP) {
        position = 'P';
        primary = g === 'SP' || g === 'CL' ? g : g === 'RP' ? 'RP' : weighted([['SP', 55], ['RP', 45]]);
        if (foreignSlot === 'foreign') primary = weighted([['SP', 85], ['RP', 15]]);
        pitchRole = primary === 'SP' ? '선발' : primary === 'CL' ? '마무리' : weighted([['중간', 70], ['필승조', 22], ['롱릴리프', 8]]);
      } else if (g === 'C') {
        position = 'C';
        primary = 'C';
      } else if (g === 'IF' || (g !== 'OF' && rnd() < 0.55)) {
        position = 'IF';
        primary = IF_ROT[ifI++ % 4];
      } else {
        position = 'OF';
        primary = OF_ROT[ofI++ % 3];
      }
      const nationality = foreignSlot === 'asia'
        ? weighted([['일본', 45], ['호주', 35], ['대만', 20]])
        : foreignSlot ? weighted([['미국', 55], ['베네수엘라', 16], ['도미니카', 14], ['쿠바', 5], ['파나마', 5], ['캐나다', 5]]) : null;
      const name = nationality === '일본' ? jpName() : nationality === '대만' ? twName() : foreignSlot ? foreignName() : koreanName();
      const height = clamp(fromQ(profile.bodies.h) + (isP ? 2 : 0) + (foreignSlot ? 3 : 0), 168, 201);
      const weight = clamp(height - 100 + gauss() * 7 + (primary === '1B' || primary === 'C' ? 5 : 0), 65, 125);
      const throws = isP ? weighted([['R', 72], ['L', 28]]) : position === 'C' || ['SS', '2B', '3B'].includes(primary) ? 'R' : weighted([['R', 78], ['L', 22]]);
      const bats = isP ? (throws === 'L' ? 'L' : weighted([['R', 85], ['L', 15]])) : weighted([['R', 52], ['L', 44], ['S', 4]]);
      const debut = isRookie ? null : foreignSlot ? 2027 - ri(0, 2) : Math.max(2008, 2027 - Math.max(1, age - ri(18, 22)));
      const uni = rnd() < 0.22;
      const school = foreignSlot ? null : isRookie ? (age >= 22 ? pick(SCHOOLS_U) : pick(SCHOOLS_H)) : uni ? pick(SCHOOLS_U) : pick(SCHOOLS_H);
      const level = isRookie ? null : spec.level1 > 0 && rnd() < spec.level1 / spec.n ? 1 : spec.level2 > 0 && rnd() < (spec.level1 + spec.level2) / spec.n ? 2 : rnd() < 0.5 ? 2 : null;
      let draftRound = null;
      let draftPick = null;
      let draftYear = null;
      if (isRookie) {
        let rd = ri(1, 11);
        for (let tries = 0; tries < 11 && rookieRounds.includes(rd); tries++) rd = (rd % 11) + 1;
        rookieRounds.push(rd);
        draftRound = rd;
        draftPick = (rd - 1) * 10 + TEAM_CODES.indexOf(code) + 1;
        draftYear = 2027;
      } else if (!foreignSlot) {
        draftYear = debut;
        draftRound = ri(1, 11);
        draftPick = (draftRound - 1) * 10 + ri(1, 10);
      }
      const roleKey = isP ? (primary === 'SP' ? 'SP' : primary === 'CL' ? 'CL' : 'RP') : primary;
      const ratings = isP ? { batting: null, pitching: pitcherRatings(ovr, roleKey, age) } : { batting: batterRatings(ovr, primary, age), pitching: null };
      const career = [];
      if (!isRookie) {
        const first = foreignSlot ? 2027 - ri(0, 1) : Math.max(debut ?? 2026, 2010);
        for (let y = first; y <= 2026; y++) {
          if (foreignSlot && y < 2026) continue;
          const yAge = age - (2027 - y);
          if (yAge < 19) continue;
          if (!foreignSlot && yAge >= 21 && yAge <= 23 && rnd() < 0.22) continue; // 병역·부상 공백
          const growth = Math.max(-18, (yAge - age) * (age < 28 ? 2.2 : 0.8));
          const yOvr = ovr + growth + gauss() * 3;
          const regular = level === 1 && yOvr >= 58 && rnd() < 0.8;
          if (!regular && rnd() < 0.35) continue;
          const tm = rnd() < 0.85 ? code : pick(TEAM_CODES);
          career.push(isP ? pitcherSeason(y, tm, yOvr, roleKey, regular) : batterSeason(y, tm, yOvr, regular));
        }
        career.reverse();
      }
      const military = foreignSlot
        ? null
        : isRookie || age <= 21
          ? { status: '미필' }
          : age >= 27
            ? { status: weighted([['군필', 80], ['예술·체육요원', 12], ['면제', 2], ['미필', 6]]) }
            : { status: weighted([['군필', 45], ['미필', 50], ['예술·체육요원', 5]]) };
      players.push({
        id: `VL-${code}-${String(idx).padStart(3, '0')}`,
        name,
        team: code,
        position,
        primary_position: primary,
        ...(pitchRole ? { pitch_role: pitchRole } : {}),
        secondary_positions: [],
        jersey: jersey(isP),
        level_2026: level,
        status: isRookie ? 'drafted_2027' : 'virtual_baseline',
        fa_approved_2027: false,
        fa_grade_2027: null,
        kbo_player_id: null,
        foreign_slot: foreignSlot,
        draft_round: draftRound,
        draft_pick: draftPick,
        draft_year: draftYear,
        draft_method: draftRound ? `${draftRound}라운드` : null,
        draft_rank_label: draftPick ? `전체 ${draftPick}순위` : null,
        debut_year: debut,
        school,
        birth_date: birth(age),
        bats,
        throws,
        height_cm: height,
        weight_kg: weight,
        salary_krw: null,
        contract_end_year: 2027 + (ovr >= 75 && !foreignSlot && !isRookie ? ri(0, 3) : 0),
        previous_league_club: foreignSlot ? pick(FOREIGN_CLUB) : null,
        foreign_meta_2026: foreignSlot
          ? {
              nationality,
              salary_usd: foreignSlot === 'asia' ? ri(10, 20) * 10000 : Math.min(1000000, Math.max(500000, Math.round((ovr * 11000) / 50000) * 50000)),
              signing_bonus_usd: foreignSlot === 'asia' ? 0 : ri(1, 3) * 50000,
              entry_history: 2027,
            }
          : null,
        futures_2026: null,
        military_verified: military ? { ...military, note: '가상 리그 생성 데이터', source: '가상 리그 생성기' } : null,
        career_by_year: career,
        game_ratings: { overall: ovr, potential: pot, ...ratings, fitness: 100, morale: ri(60, 85) },
        evaluation_v18: {
          ovr, pot, previous_ovr: ovr, previous_pot: pot,
          basis: 'virtual_league_generator', confidence: 'virtual', age_used: age,
          draft_pick_used: draftPick ?? 0, weighted_exposure: career.length,
          metric_ratings: {}, potential_range: [ovr, pot], records: career.slice(0, 3),
        },
      });
    }
  }
}

// ── 투타겸업 신인 2명 (리그 집계: 2명 · 투수형 1 / 타자형 1) ─────────
for (const [code, pitcherFirst] of [['WO', true], ['OB', false]]) {
  const p = players.find((x) => x.team === code && x.status === 'drafted_2027' && (pitcherFirst ? x.position === 'P' : x.position !== 'P' && x.position !== 'C'));
  if (!p) continue;
  const age = 2027 - Number(p.birth_date.slice(0, 4));
  const ovr = p.game_ratings.overall;
  p.position = 'TWP';
  p.primary_position = 'RF';
  delete p.pitch_role;
  p.secondary_positions = ['LF', '1B'];
  p.game_ratings.batting = batterRatings(pitcherFirst ? ovr - 4 : ovr, 'RF', age);
  p.game_ratings.pitching = pitcherRatings(pitcherFirst ? ovr : ovr - 4, 'SP', age);
  p.game_ratings.pitching.overall_pitching = pitcherFirst ? ovr : ovr - 4;
  p.game_ratings.batting.overall_offense = pitcherFirst ? ovr - 4 : ovr;
}

// ── 오프시즌 시장: 은퇴·방출·FA 승인 (리그 집계 인원수 기준) ─────
const domestic = players.filter((p) => !p.foreign_slot && p.status !== 'drafted_2027');
const ageOf = (p) => 2027 - Number(p.birth_date.slice(0, 4));
const byAgeDesc = [...domestic].sort((a, b) => ageOf(b) - ageOf(a));
for (const p of byAgeDesc.slice(0, profile.counts.retired)) {
  p.retired_after_2026 = true;
  p.retired_date = '2026-10-15';
  p.retired_note = '2026시즌 종료 후 현역 은퇴';
}
const releasable = domestic.filter((p) => !p.retired_after_2026 && p.game_ratings.overall < 55 && ageOf(p) >= 25).sort(() => rnd() - 0.5);
for (const p of releasable.slice(0, profile.counts.released)) {
  p.released_after_2026 = true;
  p.release_date = '2026-11-05';
  p.release_note = '2026시즌 종료 후 재계약 불가 (방출 · 자유계약)';
}
const faPool = domestic
  .filter((p) => !p.retired_after_2026 && !p.released_after_2026 && ageOf(p) >= 28 && p.game_ratings.overall >= 60 && p.military_verified?.status !== '미필')
  .sort(() => rnd() - 0.5);
const grades = profile.counts.grades.split('');
faPool.slice(0, grades.length).forEach((p, i) => {
  p.fa_approved_2027 = true;
  p.fa_grade_2027 = grades[i];
  p.contract_end_year = 2026;
});

// ── 상무(군 팀) 복무 선수 시드: 2025-12 입대 14명 · 2026-12 입대 10명 (리그 집계 인원 기준) ──
const TEAM_ID_BY_CODE = { LG: 'LG', HH: '한화', SSG: 'SSG', SS: '삼성', NC: 'NC', KT: 'KT', LT: '롯데', HT: 'KIA', OB: '두산', WO: '키움' };
const COHORTS = [
  { n: 14, enlistedSeason: 2025, enlistDate: '2025-12-15', returnSeason: 2027, returnRound: 62, dischargeDate: '2027-06-14', dischargeLabel: '2027년 6월 14일 전역' },
  { n: 10, enlistedSeason: 2026, enlistDate: '2026-12-07', returnSeason: 2028, returnRound: 62, dischargeDate: '2028-06-06', dischargeLabel: '2028년 6월 6일 전역' },
];
const sangmuPool = domestic
  .filter((p) => !p.retired_after_2026 && !p.released_after_2026 && !p.fa_approved_2027 && p.position !== 'TWP' && p.level_2026 !== 1 && p.level_2026 !== '1' && p.military_verified?.status === '미필' && ageOf(p) >= 21 && ageOf(p) <= 26 && p.game_ratings.overall >= 50 && p.game_ratings.overall <= 72);
for (let i = sangmuPool.length - 1; i > 0; i--) {
  const j = Math.floor(rnd() * (i + 1));
  [sangmuPool[i], sangmuPool[j]] = [sangmuPool[j], sangmuPool[i]];
}
const perTeam = {};
const sangmuRoster = [];
for (const cohort of COHORTS) {
  let taken = 0;
  for (const p of sangmuPool) {
    if (taken >= cohort.n) break;
    if (sangmuRoster.some((s) => s.sourcePlayerId === p.id) || (perTeam[p.team] ?? 0) >= 3) continue;
    perTeam[p.team] = (perTeam[p.team] ?? 0) + 1;
    taken++;
    const pitcher = p.position === 'P';
    const position = pitcher ? (p.pitch_role === '선발' ? 'SP' : 'RP') : p.primary_position ?? p.position;
    sangmuRoster.push({
      sourcePlayerId: p.id,
      name: p.name,
      originalTeamId: TEAM_ID_BY_CODE[p.team],
      role: pitcher ? '투수' : '타자',
      position,
      ...(pitcher ? { pitchRole: p.pitch_role === '선발' ? '선발' : '중간' } : {}),
      birthDate: p.birth_date,
      age: ageOf(p) - 1,
      ability: p.game_ratings.overall,
      potential: p.game_ratings.potential,
      uniformNumber: p.jersey ? Number(p.jersey) : undefined,
      enlistedSeason: cohort.enlistedSeason,
      enlistDate: cohort.enlistDate,
      returnSeason: cohort.returnSeason,
      returnRound: cohort.returnRound,
      dischargeDate: cohort.dischargeDate,
      dischargeLabel: cohort.dischargeLabel,
      note: `${cohort.enlistDate} 군 팀 입대 · ${pitcher ? '투수' : '야수'} 육성 자원 (가상)`,
    });
  }
}

const out = {
  version: 'virtual_league_2027_v1',
  generatedFrom: 'scripts/virtual-league/generateVirtualLeague.mjs (가상 인물 · 실제 인물과 무관)',
  verifiedAt: '2026-12-18',
  playerCount: players.length,
  officialRosterCount: players.filter((p) => p.status !== 'drafted_2027').length,
  draftCandidates2027: players.filter((p) => p.status === 'drafted_2027').length,
  isVirtualLeague: true,
  seed: SEED,
  sangmuRoster,
  players,
};
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`생성 완료: ${players.length}명 → ${OUT}`);
