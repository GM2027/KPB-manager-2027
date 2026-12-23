import { KBO_TEAMS } from '../data/kboTeams';
import type { CareerSave, GmInaugurationQuestionKey, GmInaugurationRecord } from '../types/kbo';
import { pushNews } from './franchiseSystems';
import { ensureGmCareerState } from './gmCareerEngine';
import { queueMediaInterviewInPlace } from './mediaInterviewEngine';

/**
 * 단장 취임식 인터랙티브 시네마틱 선택지
 * - 기자회견(운영 비전) · 계약 체결(계약 방향) · 단장실(첫 업무) 3번의 선택으로 단장 커리어 프로필을 만듦
 * - 효과는 기존 뉴스 연동 지표(구단주 신뢰 · 팬 민심 · 관중 보정)와 선수단 사기에만 소폭 반영 (게임 밸런스 유지)
 * - 새 커리어에서 1회만 반영 (이미 기록이 있으면 다시 적용하지 않음)
 */

export interface GmInaugurationOption {
  id: string;
  /** 선택 버튼에 보이는 대사 */
  line: string;
  /** 짧은 성향 라벨 */
  tag: string;
  /** 선택 직후 화면에 보이는 반응 */
  reaction: string;
  /** 효과 요약 (선택지 아래 작은 글씨) */
  effectNote: string;
  ownerTrust?: number;
  fanSentiment?: number;
  attendancePct?: number;
  /** 우리 구단 '보통' 사기 선수를 '만족'으로 (선수단 미팅) */
  moraleLift?: boolean;
}

export interface GmInaugurationQuestion {
  key: GmInaugurationQuestionKey;
  prompt: string;
  sub: string;
  options: GmInaugurationOption[];
}

export const GM_INAUGURATION_QUESTIONS: Record<GmInaugurationQuestionKey, GmInaugurationQuestion> = {
  vision: {
    key: 'vision',
    prompt: '기자: "어떤 구단을 만들 생각이십니까?"',
    sub: '취임 일성 — 단장으로서 첫 메시지를 고르세요',
    options: [
      {
        id: 'win-now',
        line: '"올해부터 우승에 도전하겠습니다."',
        tag: '우승 도전',
        reaction: '플래시가 쏟아집니다. 내일 1면은 \'우승 선언\'입니다.',
        effectNote: '구단주 신뢰 +3 · 팬 민심 +2',
        ownerTrust: 3,
        fanSentiment: 2,
      },
      {
        id: 'youth',
        line: '"젊은 선수들로 오래 강한 팀의 기틀을 다지겠습니다."',
        tag: '육성 중심',
        reaction: '육성 철학에 2군 코치진과 유망주들의 눈빛이 달라집니다.',
        effectNote: '구단주 신뢰 +1 · 팬 민심 +3',
        ownerTrust: 1,
        fanSentiment: 3,
      },
      {
        id: 'data',
        line: '"데이터와 과학으로 이기는 야구를 하겠습니다."',
        tag: '데이터 혁신',
        reaction: '전력분석팀이 박수를 칩니다. 구단주는 효율 경영에 만족합니다.',
        effectNote: '구단주 신뢰 +2 · 팬 민심 +1',
        ownerTrust: 2,
        fanSentiment: 1,
      },
      {
        id: 'fans',
        line: '"팬과 함께 호흡하는 구단을 만들겠습니다."',
        tag: '팬 퍼스트',
        reaction: '팬 커뮤니티가 들썩입니다. 예매 문의가 늘어납니다.',
        effectNote: '팬 민심 +4 · 관중 +1.5%',
        fanSentiment: 4,
        attendancePct: 1.5,
      },
    ],
  },
  contract: {
    key: 'contract',
    prompt: '구단 대표: "계약서에 어떤 조건을 담으시겠습니까?"',
    sub: '계약 방향 — 구단과 맺을 약속을 고르세요',
    options: [
      {
        id: 'performance',
        line: '성과 연동형 — "결과로 평가받겠습니다."',
        tag: '성과 연동',
        reaction: '구단 대표가 고개를 끄덕입니다. 기대치도 함께 올라갑니다.',
        effectNote: '구단주 신뢰 +3',
        ownerTrust: 3,
      },
      {
        id: 'long-term',
        line: '장기 비전형 — "3년 계획으로 체질을 바꾸겠습니다."',
        tag: '장기 비전',
        reaction: '차분한 로드맵에 프런트가 안정감을 느낍니다.',
        effectNote: '구단주 신뢰 +1 · 팬 민심 +1',
        ownerTrust: 1,
        fanSentiment: 1,
      },
      {
        id: 'field-first',
        line: '현장 존중형 — "감독과 선수단에 힘을 실어주겠습니다."',
        tag: '현장 존중',
        reaction: '감독실에서 반가운 연락이 옵니다. 선수단 분위기가 부드러워집니다.',
        effectNote: '팬 민심 +2 · 선수단 사기 소폭 상승',
        fanSentiment: 2,
        moraleLift: true,
      },
    ],
  },
  firstTask: {
    key: 'firstTask',
    prompt: '비서: "단장님, 첫 업무는 무엇으로 하시겠습니까?"',
    sub: '단장실 첫날 — 가장 먼저 챙길 일을 고르세요',
    options: [
      {
        id: 'team-meeting',
        line: '선수단 전체 미팅',
        tag: '선수단 소통',
        reaction: '라커룸에서 첫인사를 나눕니다. 선수들이 새 단장을 반깁니다.',
        effectNote: '선수단 사기 소폭 상승',
        moraleLift: true,
      },
      {
        id: 'scouting',
        line: '스카우트·전력분석 회의',
        tag: '전력 분석',
        reaction: '밤늦게까지 리포트를 검토합니다. 구단주가 성실함을 높이 삽니다.',
        effectNote: '구단주 신뢰 +2',
        ownerTrust: 2,
      },
      {
        id: 'fan-event',
        line: '팬 사인회·SNS 인사',
        tag: '팬 소통',
        reaction: '첫 인사 영상이 화제가 됩니다. 시즌권 문의가 늘어납니다.',
        effectNote: '팬 민심 +2 · 관중 +1%',
        fanSentiment: 2,
        attendancePct: 1,
      },
    ],
  },
};

const MORALE_LIFT_MAX = 8;

export const GM_INAUGURATION_ORDER: GmInaugurationQuestionKey[] = ['vision', 'contract', 'firstTask'];

export function findGmInaugurationOption(key: GmInaugurationQuestionKey, id?: string): GmInaugurationOption | undefined {
  return id ? GM_INAUGURATION_QUESTIONS[key].options.find((o) => o.id === id) : undefined;
}

/** 운영 비전 + 첫 업무 조합으로 단장 칭호 결정 */
export function resolveGmInaugurationTitle(answers: Partial<Record<GmInaugurationQuestionKey, string>>): string {
  switch (answers.vision) {
    case 'win-now':
      return answers.contract === 'performance' ? '승부사 단장' : '우승 청부사';
    case 'youth':
      return answers.contract === 'long-term' ? '왕조 설계자' : '육성의 달인';
    case 'data':
      return answers.firstTask === 'scouting' ? '세이버메트릭스 신봉자' : '데이터 혁신가';
    case 'fans':
      return answers.firstTask === 'fan-event' ? '팬들의 단장' : '소통형 리더';
    default:
      return answers.contract === 'field-first' || answers.firstTask === 'team-meeting' ? '현장형 단장' : '신임 단장';
  }
}

/**
 * 선택 결과를 커리어에 1회 반영 (뉴스 1건 발행 + 소폭 효과). 반영했으면 true.
 * 선택이 하나도 없으면(건너뛰기) 아무것도 바꾸지 않음.
 */
export function applyGmInaugurationChoicesInPlace(
  career: CareerSave,
  answers: Partial<Record<GmInaugurationQuestionKey, string>>,
  date = new Date().toISOString()
): boolean {
  if (career.gmInauguration) return false;
  const picked = GM_INAUGURATION_ORDER.map((k) => findGmInaugurationOption(k, answers[k])).filter(
    (o): o is GmInaugurationOption => Boolean(o)
  );
  if (picked.length === 0) return false;

  const cleanAnswers: GmInaugurationRecord['answers'] = {};
  for (const k of GM_INAUGURATION_ORDER) if (findGmInaugurationOption(k, answers[k])) cleanAnswers[k] = answers[k];
  const title = resolveGmInaugurationTitle(cleanAnswers);
  const teamId = career.playerTeamId;
  const clubName = career.expansion?.profile?.name || KBO_TEAMS[teamId]?.name || '구단';
  const gm = career.gmName?.trim() && career.gmName.trim() !== '단장' ? career.gmName.trim() : '신임';

  const ownerTrust = picked.reduce((s, o) => s + (o.ownerTrust ?? 0), 0);
  const fanSentiment = picked.reduce((s, o) => s + (o.fanSentiment ?? 0), 0);
  const attendancePct = picked.reduce((s, o) => s + (o.attendancePct ?? 0), 0);

  // 선수단 사기: 1군 '보통' 선수 중 주축(능력치 순) 최대 8명만 '만족'으로 (소폭)
  if (picked.some((o) => o.moraleLift)) {
    Object.values(career.players)
      .filter((p) => p.teamId === teamId && p.rosterTier === '1군' && p.morale === '보통')
      .sort((x, y) => y.ability - x.ability || x.id.localeCompare(y.id))
      .slice(0, MORALE_LIFT_MAX)
      .forEach((p) => {
        p.morale = '만족';
      });
  }

  const vision = findGmInaugurationOption('vision', cleanAnswers.vision);
  const lines = picked
    .map((o) => `· ${o.tag}: ${o.line.replace(/^[^"]*—\s*/, '').replace(/["“”]/g, '')}`)
    .join('\n');
  pushNews(career, {
    date: career.currentDate && /^\d{4}-\d{2}-\d{2}$/.test(career.currentDate) ? career.currentDate : `${career.season}-01-02`,
    category: '구단사건',
    teamId,
    headline: `${clubName} ${gm} 단장 취임 — '${title}' ${vision ? `"${vision.tag}" 선언` : '공식 출범'}`,
    body: `${clubName} 신임 단장이 취임식을 마치고 공식 업무에 들어갔다.\n${lines}\n구단 안팎에서는 새 단장의 첫 행보에 주목하고 있다.`,
    isHighlight: true,
    ownerTrustImpact: ownerTrust || undefined,
    fanSentimentImpact: fanSentiment || undefined,
    attendanceImpactPct: attendancePct || undefined,
  });

  career.gmInauguration = {
    season: career.season,
    teamId,
    answers: cleanAnswers,
    title,
    appliedAt: date,
  };
  ensureGmCareerState(career);
  queueMediaInterviewInPlace(career, 'INAUGURATION', {
    detailNote: `${clubName} 신임 단장 취임식("${title}") 직후 공식 기자회견`,
  });
  return true;
}
