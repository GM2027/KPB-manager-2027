import { KBO_TEAMS } from '../data/kboTeams';
import {
  CareerSave,
  MediaInterviewChoice,
  MediaInterviewEvent,
  MediaInterviewTriggerType,
} from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';
import { cloneCareerState } from './cloneCareerState';
import { syncPlayerMoraleFromDissatisfaction } from './dissatisfactionEngine';
import { ensureGmCareerState } from './gmCareerEngine';
import { isMilitaryServing } from './militaryEngine';

export interface MediaInterviewContext {
  playerName?: string;
  secondaryPlayerName?: string;
  partnerTeamName?: string;
  contractSummary?: string;
  streakCount?: number;
  injuryDesc?: string;
  daysOut?: number;
  managerName?: string;
  rank?: number;
  targetRank?: number;
  detailNote?: string;
}

interface InterviewTemplateSpec {
  templateId: string;
  triggerType: MediaInterviewTriggerType;
  triggerLabel: string;
  importance: 'major' | 'minor';
  reporterOutlet: string;
  reporterName: string;
  buildQuestion: (club: string, gm: string, ctx: MediaInterviewContext) => string;
  buildContextSummary: (club: string, ctx: MediaInterviewContext) => string;
  buildChoices: (club: string, gm: string, ctx: MediaInterviewContext) => MediaInterviewChoice[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const INTERVIEW_TEMPLATES: InterviewTemplateSpec[] = [
  // 1. 신임 단장 취임 (2종)
  {
    templateId: 'INAUGURATION_1',
    triggerType: 'INAUGURATION',
    triggerLabel: '신임 단장 취임 기자회견',
    importance: 'major',
    reporterOutlet: 'KPB 스포츠 데일리',
    reporterName: '김도현 기자',
    buildQuestion: (club, gm) =>
      `${club} 신임 ${gm} 단장님, 취임을 축하드립니다. 팬들이 가장 궁금해하는 올 시즌 구단 운영의 최우선 기조는 무엇입니까?`,
    buildContextSummary: (club) => `${club} 신임 단장 공식 취임 회견`,
    buildChoices: (club, gm) => [
      {
        id: 'conf',
        tone: '자신감',
        text: '우승을 목표로 과감한 전력 보강과 공격적 구단 운영을 펼치겠습니다.',
        fanDelta: 6,
        ownerTrustDelta: 3,
        moraleDelta: 4,
        mediaDelta: 4,
        reputationDelta: 2,
        pressReactionHeadline: `[취임 인터뷰] ${club} ${gm} 단장 "올 시즌 정상 도전에 모든 역량 쏟겠다"`,
        pressReactionBody: `${club} 신임 단장이 취임 일성으로 우승 도전을 선언하자 팬들과 언론의 기대감이 크게 높아졌습니다.`,
      },
      {
        id: 'cautious',
        tone: '신중함',
        text: '단기 성적과 육성·재정 건전성의 균형을 맞춰 지속 가능한 강팀을 만들겠습니다.',
        fanDelta: 2,
        ownerTrustDelta: 6,
        moraleDelta: 2,
        mediaDelta: 5,
        reputationDelta: 3,
        pressReactionHeadline: `[취임 인터뷰] ${club} ${gm} 단장 "지속 가능한 강팀 시스템 구축이 최우선"`,
        pressReactionBody: `차분하고 체계적인 구단 운영 청사진에 구단주와 야구계 전문가들이 긍정적인 평가를 보냈습니다.`,
      },
      {
        id: 'protect',
        tone: '선수단 보호',
        text: '현장 코칭스태프와 선수단이 야구에만 집중할 수 있도록 든든히 지원하겠습니다.',
        fanDelta: 3,
        ownerTrustDelta: 2,
        moraleDelta: 7,
        mediaDelta: 3,
        reputationDelta: 2,
        pressReactionHeadline: `[취임 인터뷰] ${club} ${gm} 단장 "현장 존중·선수단 전폭 지원 약속"`,
        pressReactionBody: `현장 중심의 프런트 기조 선언에 라커룸 분위기가 한층 밝아졌습니다.`,
      },
    ],
  },
  {
    templateId: 'INAUGURATION_2',
    triggerType: 'INAUGURATION',
    triggerLabel: '신임 단장 취임 미디어데이',
    importance: 'major',
    reporterOutlet: '베이스볼 위클리',
    reporterName: '박서연 기자',
    buildQuestion: (club) =>
      `${club} 팬들은 최근 몇 년간 구단의 방향성에 갈증을 느껴왔습니다. 임기 내 꼭 이루고 싶은 약속을 하나만 꼽아주신다면요?`,
    buildContextSummary: (club) => `${club} 프런트 출범 미디어데이`,
    buildChoices: (club, gm) => [
      {
        id: 'conf',
        tone: '자신감',
        text: '임기 내 반드시 챔피언십 트로피를 홈 구장에 들어 올리겠습니다.',
        fanDelta: 7,
        ownerTrustDelta: 4,
        moraleDelta: 3,
        mediaDelta: 4,
        reputationDelta: 2,
        pressReactionHeadline: `[미디어데이] ${club} ${gm} 단장 "임기 내 챔피언십 우승 반드시 달성"`,
        pressReactionBody: `당찬 우승 공약이 팬들의 열광적인 반응을 이끌어냈습니다.`,
      },
      {
        id: 'cautious',
        tone: '신중함',
        text: '데이터와 스카우팅을 고도화해 매년 가을야구에 진출하는 꾸준한 팀으로 만들겠습니다.',
        fanDelta: 3,
        ownerTrustDelta: 5,
        moraleDelta: 2,
        mediaDelta: 6,
        reputationDelta: 3,
        pressReactionHeadline: `[미디어데이] ${club} ${gm} 단장 "데이터 기반의 꾸준한 강팀 지향"`,
        pressReactionBody: `현실적이고 논리적인 비전 제시로 언론의 호평을 받았습니다.`,
      },
      {
        id: 'neutral',
        tone: '원론적 답변',
        text: '구단 구성원 모두가 기본에 충실하며 팬들께 부끄럽지 않은 야구를 보이겠습니다.',
        fanDelta: 1,
        ownerTrustDelta: 2,
        moraleDelta: 1,
        mediaDelta: 1,
        reputationDelta: 1,
        pressReactionHeadline: `[미디어데이] ${club} ${gm} 단장 "기본에 충실한 구단 운영 다짐"`,
        pressReactionBody: `무난하고 차분한 취임 소감으로 큰 논란 없이 회견을 마쳤습니다.`,
      },
    ],
  },

  // 2. 대형 FA 계약 (2종)
  {
    templateId: 'BIG_FA_1',
    triggerType: 'BIG_FA_SIGNING',
    triggerLabel: '대형 FA 계약 기자회견',
    importance: 'major',
    reporterOutlet: '일간 스포츠투데이',
    reporterName: '이준호 기자',
    buildQuestion: (club, _gm, ctx) =>
      `${ctx.playerName ?? '핵심 FA 선수'}와 ${ctx.contractSummary ?? '대형 계약'}을 체결했습니다. 오버페이 우려와 샐러리캡 부담에 대한 단장님의 생각은 무엇입니까?`,
    buildContextSummary: (club, ctx) => `${club} ${ctx.playerName ?? 'FA'} ${ctx.contractSummary ?? '대형 계약'} 체결`,
    buildChoices: (club, _gm, ctx) => [
      {
        id: 'conf',
        tone: '자신감',
        text: `${ctx.playerName ?? '해당 선수'}의 기량과 우승 기여도를 감안하면 충분히 가치 있는 투자입니다.`,
        fanDelta: 6,
        ownerTrustDelta: 2,
        moraleDelta: 6,
        mediaDelta: 3,
        reputationDelta: 3,
        pressReactionHeadline: `[FA 회견] ${club} 단장 "${ctx.playerName ?? 'FA'} 영입은 우승을 위한 필연적 투자"`,
        pressReactionBody: `확신에 찬 프런트의 지지 발언에 선수단과 팬덤의 사기가 크게 올라갔습니다.`,
      },
      {
        id: 'cautious',
        tone: '신중함',
        text: '연도별 지급 구조와 샐러리캡 시뮬레이션을 면밀히 검토해 감당 가능한 범위에서 계약했습니다.',
        fanDelta: 2,
        ownerTrustDelta: 6,
        moraleDelta: 3,
        mediaDelta: 6,
        reputationDelta: 4,
        pressReactionHeadline: `[FA 회견] ${club} 단장 "샐러리캡·장기 재정 모두 계산된 합리적 계약"`,
        pressReactionBody: `재정 건전성까지 챙긴 설명에 구단주와 언론이 높은 점수를 매겼습니다.`,
      },
      {
        id: 'protect',
        tone: '선수단 보호',
        text: '금액보다 선수가 우리 팀에서 보여줄 리더십과 헌신에 주목해 주시길 부탁드립니다.',
        fanDelta: 3,
        ownerTrustDelta: 1,
        moraleDelta: 7,
        mediaDelta: 2,
        reputationDelta: 2,
        pressReactionHeadline: `[FA 회견] ${club} 단장 "금액 프레임보다 팀 리더십에 기대"`,
        pressReactionBody: `영입 선수의 부담을 덜어주는 발언에 클럽하우스 신뢰가 높아졌습니다.`,
      },
    ],
  },
  {
    templateId: 'BIG_FA_2',
    triggerType: 'BIG_FA_SIGNING',
    triggerLabel: 'FA 스토브리그 인터뷰',
    importance: 'major',
    reporterOutlet: '야구 매거진 K',
    reporterName: '최유진 기자',
    buildQuestion: (club, _gm, ctx) =>
      `${ctx.playerName ?? 'FA 스타'} 합류로 ${club} 전력 지형이 크게 바뀌었습니다. 추가 전력 보강 계획도 있으신가요?`,
    buildContextSummary: (club, ctx) => `${club} ${ctx.playerName ?? 'FA'} 영입 완료`,
    buildChoices: (club, _gm, ctx) => [
      {
        id: 'conf',
        tone: '자신감',
        text: '필요한 포지션이라면 시장 끝까지 문을 열어두고 우승 전력을 완성하겠습니다.',
        fanDelta: 5,
        ownerTrustDelta: 1,
        moraleDelta: 3,
        mediaDelta: 4,
        reputationDelta: 2,
        pressReactionHeadline: `[스토브리그] ${club} 단장 "${ctx.playerName ?? 'FA'}에 멈추지 않는다, 전력 보강 계속 검토"`,
        pressReactionBody: `적극적인 전력 보강 의지에 팬 커뮤니티가 들썩이고 있습니다.`,
      },
      {
        id: 'cautious',
        tone: '신중함',
        text: '이제는 내부 육성 자원과 기존 선수단의 조화에 초점을 맞춰 균형을 잡겠습니다.',
        fanDelta: 2,
        ownerTrustDelta: 5,
        moraleDelta: 4,
        mediaDelta: 4,
        reputationDelta: 3,
        pressReactionHeadline: `[스토브리그] ${club} 단장 "큰 퍼즐 맞췄다…이제는 내부 시너지 극대화"`,
        pressReactionBody: `안정적인 로스터 운영 계획에 기존 선수단과 구단주 모두 안도했습니다.`,
      },
      {
        id: 'neutral',
        tone: '원론적 답변',
        text: '구단 내부 기준에 따라 차분하게 스토브리그 잔여 일정을 소화하겠습니다.',
        fanDelta: 0,
        ownerTrustDelta: 2,
        moraleDelta: 1,
        mediaDelta: 1,
        reputationDelta: 1,
        pressReactionHeadline: `[스토브리그] ${club} 단장 "잔여 오프시즌 차분히 대응"`,
        pressReactionBody: `신중하고 절제된 답변으로 협상 패를 노출하지 않았습니다.`,
      },
    ],
  },

  // 3. 블록버스터 트레이드 (2종)
  {
    templateId: 'TRADE_1',
    triggerType: 'BLOCKBUSTER_TRADE',
    triggerLabel: '대형 트레이드 기자회견',
    importance: 'major',
    reporterOutlet: 'KPB 스포츠 데일리',
    reporterName: '정민수 기자',
    buildQuestion: (_club, _gm, ctx) =>
      `${ctx.partnerTeamName ?? '상대 구단'}과의 대형 트레이드(${ctx.playerName ?? '핵심 자원'} 포함)는 팬들 사이에서도 찬반이 엇갈립니다. 결단을 내린 결정적 배경은 무엇인가요?`,
    buildContextSummary: (club, ctx) => `${club} ↔ ${ctx.partnerTeamName ?? '타 구단'} 대형 트레이드`,
    buildChoices: (club, _gm, ctx) => [
      {
        id: 'conf',
        tone: '자신감',
        text: '우리 팀의 가장 약한 고리를 정확히 메운 윈-윈 트레이드라고 확신합니다.',
        fanDelta: 4,
        ownerTrustDelta: 4,
        moraleDelta: 3,
        mediaDelta: 4,
        reputationDelta: 3,
        pressReactionHeadline: `[트레이드 회견] ${club} 단장 "약점 정조준한 승부수, 결과로 증명할 것"`,
        pressReactionBody: `${ctx.partnerTeamName ?? '상대 구단'}과의 빅딜 배경을 명쾌하게 설명하며 자신감을 보였습니다.`,
      },
      {
        id: 'accountable',
        tone: '책임 인정',
        text: '아쉬워하실 팬들의 마음을 잘 압니다. 이 결정의 결과는 단장인 제가 온전히 책임지겠습니다.',
        fanDelta: 5,
        ownerTrustDelta: 3,
        moraleDelta: 4,
        mediaDelta: 6,
        reputationDelta: 4,
        pressReactionHeadline: `[트레이드 회견] ${club} 단장 "팬들의 아쉬움 공감…트레이드 결과 책임지겠다"`,
        pressReactionBody: `책임감 있는 태도에 반발하던 여론이 빠르게 진정되는 분위기입니다.`,
      },
      {
        id: 'protect',
        tone: '선수단 보호',
        text: '떠난 선수의 헌신에 깊이 감사드리며, 새로 합류한 선수가 빠르게 녹아들도록 적극 돕겠습니다.',
        fanDelta: 4,
        ownerTrustDelta: 2,
        moraleDelta: 6,
        mediaDelta: 4,
        reputationDelta: 3,
        pressReactionHeadline: `[트레이드 회견] ${club} 단장 "떠난 선수에 예우, 합류 선수에 전폭 신뢰"`,
        pressReactionBody: `품격 있는 메시지에 양 구단 팬들과 선수단 모두 호응했습니다.`,
      },
    ],
  },
  {
    templateId: 'TRADE_2',
    triggerType: 'BLOCKBUSTER_TRADE',
    triggerLabel: '트레이드 마감 브리핑',
    importance: 'major',
    reporterOutlet: '베이스볼 프레스',
    reporterName: '한지민 기자',
    buildQuestion: (club, _gm, ctx) =>
      `${ctx.partnerTeamName ?? '상대 구단'}과의 빅딜 이후 ${club}의 승부처 운영에 큰 변화가 예상됩니다. 이번 트레이드가 팀의 시간표를 앞당길까요?`,
    buildContextSummary: (club, ctx) => `${club} 주요 트레이드 단행`,
    buildChoices: (club) => [
      {
        id: 'conf',
        tone: '자신감',
        text: '지금이 승부수를 던질 적기라고 판단했습니다. 남은 시즌 더 높은 곳을 바라보겠습니다.',
        fanDelta: 5,
        ownerTrustDelta: 3,
        moraleDelta: 4,
        mediaDelta: 3,
        reputationDelta: 2,
        pressReactionHeadline: `[트레이드 브리핑] ${club} 단장 "지금이 승부처…더 높은 순위 정조준"`,
        pressReactionBody: `과감한 승부수 선언에 팬들의 기대가 커졌습니다.`,
      },
      {
        id: 'cautious',
        tone: '신중함',
        text: '단기 효과뿐 아니라 향후 3~4년 로스터 밸런스까지 고려한 구조적 재편입니다.',
        fanDelta: 2,
        ownerTrustDelta: 5,
        moraleDelta: 2,
        mediaDelta: 5,
        reputationDelta: 3,
        pressReactionHeadline: `[트레이드 브리핑] ${club} 단장 "향후 3~4년 내다본 중장기 로스터 재편"`,
        pressReactionBody: `장기적 안목을 강조한 설명에 전문가들의 평가가 우호적입니다.`,
      },
      {
        id: 'neutral',
        tone: '원론적 답변',
        text: '모든 트레이드는 경기장 위 결과로 평가받는 만큼 조용히 준비하겠습니다.',
        fanDelta: 1,
        ownerTrustDelta: 2,
        moraleDelta: 1,
        mediaDelta: 2,
        reputationDelta: 1,
        pressReactionHeadline: `[트레이드 브리핑] ${club} 단장 "평가는 그라운드 위 결과에 맡길 것"`,
        pressReactionBody: `담백한 답변으로 과열된 해석을 경계했습니다.`,
      },
    ],
  },

  // 4. 감독 경질 및 선임 (2종)
  {
    templateId: 'MANAGER_1',
    triggerType: 'MANAGER_CHANGE',
    triggerLabel: '사령탑 교체 기자회견',
    importance: 'major',
    reporterOutlet: '스포츠 헤럴드',
    reporterName: '윤태웅 기자',
    buildQuestion: (club, _gm, ctx) =>
      `${club}의 감독 교체(${ctx.managerName ?? '신임 감독'}) 결정이 전격 발표됐습니다. 프런트와 새 사령탑의 역할 분담은 어떻게 가져가실 계획입니까?`,
    buildContextSummary: (club, ctx) => `${club} 사령탑 인사 (${ctx.managerName ?? '감독 변동'})`,
    buildChoices: (club, _gm, ctx) => [
      {
        id: 'protect',
        tone: '선수단 보호',
        text: '경기 운영은 새 감독님께 전권을 맡기고, 프런트는 데이터와 전력 지원에만 집중하겠습니다.',
        fanDelta: 4,
        ownerTrustDelta: 3,
        moraleDelta: 6,
        mediaDelta: 5,
        reputationDelta: 3,
        pressReactionHeadline: `[감독 교체] ${club} 단장 "${ctx.managerName ?? '신임 감독'} 체제 전폭 신뢰·현장 자율 보장"`,
        pressReactionBody: `명확한 역할 분담 천명에 선수단과 코칭스태프가 빠르게 안정을 찾고 있습니다.`,
      },
      {
        id: 'accountable',
        tone: '책임 인정',
        text: '변화가 불가피했던 상황에 프런트 역시 무거운 책임을 느낍니다. 새 체제에서 반등하겠습니다.',
        fanDelta: 5,
        ownerTrustDelta: 4,
        moraleDelta: 3,
        mediaDelta: 6,
        reputationDelta: 4,
        pressReactionHeadline: `[감독 교체] ${club} 단장 "프런트도 무거운 책임 통감…쇄신으로 보답"`,
        pressReactionBody: `책임을 회피하지 않는 태도에 비판 여론이 수그러들었습니다.`,
      },
      {
        id: 'cautious',
        tone: '신중함',
        text: '중장기 구단 철학을 공유할 수 있는 최적의 지도자를 모셨습니다. 인내심을 갖고 지켜봐 주십시오.',
        fanDelta: 2,
        ownerTrustDelta: 5,
        moraleDelta: 3,
        mediaDelta: 4,
        reputationDelta: 2,
        pressReactionHeadline: `[감독 교체] ${club} 단장 "구단 철학 일치하는 적임자…중장기 도약 준비"`,
        pressReactionBody: `체계적인 선임 배경 설명에 구단주 신뢰가 상승했습니다.`,
      },
    ],
  },

  // 5. 주요 선수 부상 (2종)
  {
    templateId: 'INJURY_1',
    triggerType: 'KEY_PLAYER_INJURY',
    triggerLabel: '주축 선수 부상 브리핑',
    importance: 'minor',
    reporterOutlet: 'KPB 베이스볼 뉴스',
    reporterName: '송민아 기자',
    buildQuestion: (club, _gm, ctx) =>
      `핵심 전력 ${ctx.playerName ?? '주축 선수'}가 ${ctx.injuryDesc ?? '부상'}(예상 ${ctx.daysOut ?? 21}일)으로 이탈했습니다. 조기 복귀를 추진할지, 대체 전력으로 버틸지 궁금합니다.`,
    buildContextSummary: (club, ctx) => `${club} ${ctx.playerName ?? '핵심 선수'} ${ctx.injuryDesc ?? '부상 이탈'}`,
    buildChoices: (club, _gm, ctx) => [
      {
        id: 'protect',
        tone: '선수단 보호',
        text: '단 1%의 재발 위험도 감수하지 않겠습니다. 메디컬 7단계 재활을 완벽히 마친 뒤 복귀시키겠습니다.',
        fanDelta: 4,
        ownerTrustDelta: 3,
        moraleDelta: 7,
        mediaDelta: 5,
        reputationDelta: 3,
        pressReactionHeadline: `[부상 브리핑] ${club} 단장 "${ctx.playerName ?? '주축'} 무리한 복귀 절대 없다…완벽 재활 최우선"`,
        pressReactionBody: `선수 건강을 최우선으로 삼은 원칙에 선수단 신뢰가 크게 높아졌습니다.`,
      },
      {
        id: 'conf',
        tone: '자신감',
        text: '아쉬운 공백이지만 우리 2군과 백업 뎁스를 믿습니다. 위기를 새 스타 발굴의 기회로 삼겠습니다.',
        fanDelta: 5,
        ownerTrustDelta: 3,
        moraleDelta: 5,
        mediaDelta: 4,
        reputationDelta: 2,
        pressReactionHeadline: `[부상 브리핑] ${club} 단장 "뎁스 자신 있다…백업·유망주에겐 절호의 기회"`,
        pressReactionBody: `긍정적인 메시지에 2군과 백업 선수들의 의욕이 고취됐습니다.`,
      },
      {
        id: 'cautious',
        tone: '신중함',
        text: '의료진 소견을 매일 점검하며 필요할 경우 트레이드나 외부 보강 가능성도 차분히 검토하겠습니다.',
        fanDelta: 2,
        ownerTrustDelta: 4,
        moraleDelta: 1,
        mediaDelta: 4,
        reputationDelta: 2,
        pressReactionHeadline: `[부상 브리핑] ${club} 단장 "재활 경과 주시하며 모든 대안 열어둘 것"`,
        pressReactionBody: `현실적인 위기관리 대응에 프런트의 안정감이 돋보였습니다.`,
      },
    ],
  },

  // 6. 연승 (2종)
  {
    templateId: 'WIN_STREAK_1',
    triggerType: 'WIN_STREAK',
    triggerLabel: '파죽의 연승 인터뷰',
    importance: 'minor',
    reporterOutlet: '스포츠 포커스',
    reporterName: '강태호 기자',
    buildQuestion: (club, _gm, ctx) =>
      `${club}이(가) 파죽의 ${ctx.streakCount ?? 5}연승을 질주하며 리그를 뜨겁게 달구고 있습니다. 이 기세의 원동력을 무엇으로 보십니까?`,
    buildContextSummary: (club, ctx) => `${club} ${ctx.streakCount ?? 5}연승 질주`,
    buildChoices: (club, _gm, ctx) => [
      {
        id: 'protect',
        tone: '선수단 보호',
        text: '보이지 않는 곳에서 땀 흘린 선수단과 코칭스태프의 팀워크 덕분입니다. 모든 공을 현장에 돌립니다.',
        fanDelta: 5,
        ownerTrustDelta: 3,
        moraleDelta: 6,
        mediaDelta: 5,
        reputationDelta: 3,
        pressReactionHeadline: `[연승 인터뷰] ${club} 단장 "${ctx.streakCount ?? 5}연승의 주인공은 선수단과 코칭스태프"`,
        pressReactionBody: `겸손하게 공을 현장으로 돌린 인터뷰가 팀 분위기를 더욱 뜨겁게 만들었습니다.`,
      },
      {
        id: 'conf',
        tone: '자신감',
        text: '비시즌 동안 착실히 쌓아 올린 전력이 이제 제 궤도에 올랐습니다. 우승 레이스까지 밀어붙이겠습니다.',
        fanDelta: 7,
        ownerTrustDelta: 4,
        moraleDelta: 4,
        mediaDelta: 4,
        reputationDelta: 2,
        pressReactionHeadline: `[연승 인터뷰] ${club} 단장 "이제 시작일 뿐…우승 경쟁 본격 가속"`,
        pressReactionBody: `기세등등한 선언에 홈 관중 열기와 팬 여론이 크게 달아올랐습니다.`,
      },
      {
        id: 'cautious',
        tone: '신중함',
        text: '긴 시즌 중 찾아온 좋은 흐름일 뿐입니다. 연승 때일수록 투수진 피로 관리와 부상 예방에 집중하겠습니다.',
        fanDelta: 2,
        ownerTrustDelta: 5,
        moraleDelta: 2,
        mediaDelta: 6,
        reputationDelta: 3,
        pressReactionHeadline: `[연승 인터뷰] ${club} 단장 "들뜨지 않겠다…부상·체력 관리가 진짜 승부"`,
        pressReactionBody: `냉정한 리스크 관리 의식에 구단주와 언론의 신뢰가 두터워졌습니다.`,
      },
    ],
  },

  // 7. 연패 (2종)
  {
    templateId: 'LOSE_STREAK_1',
    triggerType: 'LOSE_STREAK',
    triggerLabel: '연패 탈출 현안 인터뷰',
    importance: 'major',
    reporterOutlet: '일간 스포츠투데이',
    reporterName: '오세훈 기자',
    buildQuestion: (club, _gm, ctx) =>
      `${club}이(가) ${ctx.streakCount ?? 5}연패의 깊은 수렁에 빠지며 팬들의 비판이 거셉니다. 프런트 차원의 타개책이 있으신가요?`,
    buildContextSummary: (club, ctx) => `${club} ${ctx.streakCount ?? 5}연패 부진`,
    buildChoices: (club, _gm, ctx) => [
      {
        id: 'accountable',
        tone: '책임 인정',
        text: '팬들께 송구합니다. 선수 탓이 아니라 전력 구성의 부족함이며, 단장인 제 책임으로 반등을 만들겠습니다.',
        fanDelta: 5,
        ownerTrustDelta: 2,
        moraleDelta: 5,
        mediaDelta: 6,
        reputationDelta: 3,
        pressReactionHeadline: `[연패 회견] ${club} 단장 "${ctx.streakCount ?? 5}연패 책임은 전적으로 단장 몫…반드시 반등"`,
        pressReactionBody: `솔직한 사과와 책임 인정에 들끓던 팬심이 일부 진정되고 선수단 부담도 줄었습니다.`,
      },
      {
        id: 'protect',
        tone: '선수단 보호',
        text: '선수들이 누구보다 괴로워하고 있습니다. 흔들리지 않고 현장을 끝까지 신뢰하겠습니다.',
        fanDelta: 1,
        ownerTrustDelta: 1,
        moraleDelta: 8,
        mediaDelta: 3,
        reputationDelta: 2,
        pressReactionHeadline: `[연패 회견] ${club} 단장 "위기일수록 선수단·코칭스태프 끝까지 믿는다"`,
        pressReactionBody: `흔들림 없는 신뢰 메시지가 위축된 라커룸의 결속력을 되살렸습니다.`,
      },
      {
        id: 'cautious',
        tone: '신중함',
        text: '엔트리 재정비와 2군 콜업, 필요 시 트레이드까지 모든 카드를 냉정하게 검토하고 있습니다.',
        fanDelta: 3,
        ownerTrustDelta: 5,
        moraleDelta: -2,
        mediaDelta: 4,
        reputationDelta: 2,
        pressReactionHeadline: `[연패 회견] ${club} 단장 "엔트리 쇄신·외부 보강 등 모든 타개책 검토"`,
        pressReactionBody: `단호한 대책 예고에 구단주 신뢰는 유지됐으나 선수단 긴장감이 높아졌습니다.`,
      },
    ],
  },

  // 8. 외국인 선수 교체 (1종)
  {
    templateId: 'FOREIGN_SWAP_1',
    triggerType: 'FOREIGN_REPLACEMENT',
    triggerLabel: '외국인 선수 교체 브리핑',
    importance: 'minor',
    reporterOutlet: '베이스볼 위클리',
    reporterName: '박서연 기자',
    buildQuestion: (club, _gm, ctx) =>
      `${club}이(가) 새 외국인 선수 ${ctx.playerName ?? '신규 외인'} 영입을 확정했습니다. 기대하는 역할과 적응 지원 계획은 무엇인가요?`,
    buildContextSummary: (club, ctx) => `${club} 외국인 교체 (${ctx.playerName ?? '신규 영입'})`,
    buildChoices: (club, _gm, ctx) => [
      {
        id: 'conf',
        tone: '자신감',
        text: '리그 최정상급 임팩트를 낼 수 있는 검증된 카드입니다. 곧바로 팀의 중심이 될 것입니다.',
        fanDelta: 5,
        ownerTrustDelta: 2,
        moraleDelta: 3,
        mediaDelta: 3,
        reputationDelta: 2,
        pressReactionHeadline: `[외인 교체] ${club} 단장 "${ctx.playerName ?? '새 외인'}, 판도를 바꿀 핵심 전력"`,
        pressReactionBody: `기대감을 키우는 발언에 팬들의 관심이 새 외국인 선수에게 쏠렸습니다.`,
      },
      {
        id: 'protect',
        tone: '선수단 보호',
        text: '낯선 리그에 빠르게 적응할 수 있도록 생활·데이터·통역 전반을 세심하게 지원하겠습니다.',
        fanDelta: 3,
        ownerTrustDelta: 3,
        moraleDelta: 5,
        mediaDelta: 4,
        reputationDelta: 2,
        pressReactionHeadline: `[외인 교체] ${club} 단장 "적응이 최우선…전방위 지원으로 연착륙 도울 것"`,
        pressReactionBody: `세심한 지원 약속이 팀 내 외국인 선수들의 신뢰를 높였습니다.`,
      },
      {
        id: 'neutral',
        tone: '원론적 답변',
        text: '스카우트 팀의 종합 평가를 거친 영입이며, 차분히 실전 적응 과정을 지켜보겠습니다.',
        fanDelta: 1,
        ownerTrustDelta: 3,
        moraleDelta: 1,
        mediaDelta: 2,
        reputationDelta: 1,
        pressReactionHeadline: `[외인 교체] ${club} 단장 "스카우트 검증 마친 영입, 실전 적응 주시"`,
        pressReactionBody: `과장 없는 설명으로 안정적인 여론을 유지했습니다.`,
      },
    ],
  },

  // 9. 신인 드래프트 (1종)
  {
    templateId: 'ROOKIE_DRAFT_1',
    triggerType: 'ROOKIE_DRAFT',
    triggerLabel: '신인 드래프트 종료 인터뷰',
    importance: 'minor',
    reporterOutlet: '유망주 리포트',
    reporterName: '정민수 기자',
    buildQuestion: (club, _gm, ctx) =>
      `${club}이(가) ${ctx.playerName ?? '1라운드 지명 신인'}을 포함해 올해 신인 드래프트를 마무리했습니다. 이번 지명 전략에 몇 점을 주시겠습니까?`,
    buildContextSummary: (club, ctx) => `${club} 신인 드래프트 완료 (${ctx.playerName ?? '1R 지명'})`,
    buildChoices: (club, _gm, ctx) => [
      {
        id: 'conf',
        tone: '자신감',
        text: `${ctx.playerName ?? '1라운드 신인'}을 비롯해 우리가 원하던 미래 핵심 자원을 모두 잡은 만족스러운 드래프트였습니다.`,
        fanDelta: 5,
        ownerTrustDelta: 4,
        moraleDelta: 4,
        mediaDelta: 4,
        reputationDelta: 2,
        pressReactionHeadline: `[드래프트] ${club} 단장 "${ctx.playerName ?? '1R 신인'} 지명 대만족…구단 미래 10년 책임질 자원"`,
        pressReactionBody: `신인 선수들에 대한 강한 확신이 팬들의 기대감을 끌어올렸습니다.`,
      },
      {
        id: 'cautious',
        tone: '신중함',
        text: '지명은 시작일 뿐입니다. 2군 육성 프로그램과 단계적 성장으로 3년 뒤 진짜 가치를 증명하겠습니다.',
        fanDelta: 3,
        ownerTrustDelta: 5,
        moraleDelta: 3,
        mediaDelta: 5,
        reputationDelta: 3,
        pressReactionHeadline: `[드래프트] ${club} 단장 "지명보다 육성이 본질…체계적 성장 지원할 것"`,
        pressReactionBody: `내실 있는 육성 철학이 야구계와 구단주로부터 호평을 받았습니다.`,
      },
      {
        id: 'neutral',
        tone: '원론적 답변',
        text: '스카우트 팀이 1년간 발로 뛴 결과물입니다. 신인들이 프로 무대에 잘 안착하길 기대합니다.',
        fanDelta: 2,
        ownerTrustDelta: 2,
        moraleDelta: 2,
        mediaDelta: 2,
        reputationDelta: 1,
        pressReactionHeadline: `[드래프트] ${club} 단장 "스카우트 팀 노고에 감사…신인들의 연착륙 기대"`,
        pressReactionBody: `프런트 실무진을 치하하는 따뜻한 인터뷰로 마무리했습니다.`,
      },
    ],
  },

  // 10. 포스트시즌 진출 및 탈락 (1종)
  {
    templateId: 'POSTSEASON_1',
    triggerType: 'POSTSEASON_RESULT',
    triggerLabel: '포스트시즌 결산 인터뷰',
    importance: 'major',
    reporterOutlet: 'KPB 스포츠 데일리',
    reporterName: '김도현 기자',
    buildQuestion: (club, _gm, ctx) =>
      `${club}의 포스트시즌 여정(${ctx.detailNote ?? '가을야구 일정'})이 큰 주목을 받았습니다. 단장님께서 보신 가장 큰 수확과 과제는 무엇입니까?`,
    buildContextSummary: (club, ctx) => `${club} 포스트시즌 결산 (${ctx.detailNote ?? ''})`,
    buildChoices: (club) => [
      {
        id: 'protect',
        tone: '선수단 보호',
        text: '마지막 공 하나까지 최선을 다해준 선수단이 자랑스럽습니다. 이 경험이 내년 더 큰 도약의 밑거름이 될 것입니다.',
        fanDelta: 5,
        ownerTrustDelta: 3,
        moraleDelta: 7,
        mediaDelta: 5,
        reputationDelta: 3,
        pressReactionHeadline: `[가을야구 인터뷰] ${club} 단장 "끝까지 싸운 선수단 자랑스러워…더 강해져 돌아온다"`,
        pressReactionBody: `진심 어린 격려에 팬들과 선수단 모두 박수를 보냈습니다.`,
      },
      {
        id: 'accountable',
        tone: '책임 인정',
        text: '큰 경기에서 드러난 약점을 냉정히 복기하고, 이번 오프시즌 확실히 보강해 팬들께 보답하겠습니다.',
        fanDelta: 5,
        ownerTrustDelta: 5,
        moraleDelta: 2,
        mediaDelta: 6,
        reputationDelta: 4,
        pressReactionHeadline: `[가을야구 인터뷰] ${club} 단장 "드러난 약점 정면 돌파…오프시즌 확실히 보강"`,
        pressReactionBody: `명확한 복기와 보강 의지가 구단주와 팬들의 신뢰를 끌어올렸습니다.`,
      },
      {
        id: 'conf',
        tone: '자신감',
        text: '우리의 우승 창은 이제 막 열렸습니다. 내년에는 더 압도적인 전력으로 정상에 도전하겠습니다.',
        fanDelta: 6,
        ownerTrustDelta: 3,
        moraleDelta: 4,
        mediaDelta: 3,
        reputationDelta: 2,
        pressReactionHeadline: `[가을야구 인터뷰] ${club} 단장 "우승 창은 이제 시작…내년 정상 탈환 선언"`,
        pressReactionBody: `강렬한 다음 시즌 출사표에 팬들이 뜨겁게 호응했습니다.`,
      },
    ],
  },

  // 11. 챔피언십 시리즈 우승 (1종)
  {
    templateId: 'CHAMPIONSHIP_1',
    triggerType: 'CHAMPIONSHIP_TITLE',
    triggerLabel: '챔피언십 시리즈 우승 공식 회견',
    importance: 'major',
    reporterOutlet: 'KPB 스포츠 데일리',
    reporterName: '이준호 기자',
    buildQuestion: (club, gm) =>
      `${club}의 챔피언십 시리즈 우승을 진심으로 축하드립니다! ${gm} 단장님, 우승의 감격과 함께 왕조 도전에 대한 각오를 들려주시겠습니까?`,
    buildContextSummary: (club) => `${club} 챔피언십 시리즈 우승 달성!`,
    buildChoices: (club, gm) => [
      {
        id: 'protect',
        tone: '선수단 보호',
        text: '피땀 흘린 선수단, 코칭스태프, 그리고 끝까지 응원해 주신 팬 여러분께 이 영광을 모두 바칩니다.',
        fanDelta: 10,
        ownerTrustDelta: 7,
        moraleDelta: 10,
        mediaDelta: 8,
        reputationDelta: 6,
        pressReactionHeadline: `[우승 인터뷰] ${club} ${gm} 단장 "모든 영광은 선수단과 팬 여러분의 것"`,
        pressReactionBody: `품격 있는 우승 소감에 구단 팬덤과 야구계 전체가 찬사를 보냈습니다.`,
      },
      {
        id: 'conf',
        tone: '자신감',
        text: '오늘의 우승은 끝이 아니라 왕조의 서막입니다. 내년에도 2연패에 도전하겠습니다.',
        fanDelta: 9,
        ownerTrustDelta: 8,
        moraleDelta: 7,
        mediaDelta: 7,
        reputationDelta: 7,
        pressReactionHeadline: `[우승 인터뷰] ${club} ${gm} 단장 "이제 왕조의 서막…내년 2연패 정조준"`,
        pressReactionBody: `당당한 왕조 선언이 리그 전체에 강렬한 인상을 남겼습니다.`,
      },
      {
        id: 'cautious',
        tone: '신중함',
        text: '우승의 기쁨은 오늘까지만 누리고, 내일부터 바로 내년 시즌 전력 유지와 차세대 육성을 준비하겠습니다.',
        fanDelta: 5,
        ownerTrustDelta: 9,
        moraleDelta: 4,
        mediaDelta: 8,
        reputationDelta: 6,
        pressReactionHeadline: `[우승 인터뷰] ${club} ${gm} 단장 "기쁨은 오늘까지…내일부터 차기 시즌 준비"`,
        pressReactionBody: `우승 직후에도 냉정함을 잃지 않는 프로페셔널한 태도에 언론의 극찬이 쏟아졌습니다.`,
      },
    ],
  },

  // 12. 구단 운영 목표 미달 (1종)
  {
    templateId: 'GOAL_MISSED_1',
    triggerType: 'GOAL_MISSED',
    triggerLabel: '시즌 결산 · 목표 미달 해명 회견',
    importance: 'major',
    reporterOutlet: '스포츠 헤럴드',
    reporterName: '오세훈 기자',
    buildQuestion: (club, _gm, ctx) =>
      `올 시즌 ${club}은(는) 구단 목표(${ctx.targetRank ?? 5}위 이내)에 미치지 못한 ${ctx.rank ?? 8}위로 시즌을 마쳤습니다. 팬들과 구단주께 어떤 말씀을 전하시겠습니까?`,
    buildContextSummary: (club, ctx) => `${club} 시즌 ${ctx.rank ?? 8}위 (목표 ${ctx.targetRank ?? 5}위 미달)`,
    buildChoices: (club) => [
      {
        id: 'accountable',
        tone: '책임 인정',
        text: '변명의 여지가 없는 결과입니다. 모든 책임을 통감하며 오프시즌 강도 높은 쇄신으로 반드시 반등하겠습니다.',
        fanDelta: 5,
        ownerTrustDelta: 5,
        moraleDelta: 3,
        mediaDelta: 6,
        reputationDelta: 3,
        pressReactionHeadline: `[결산 회견] ${club} 단장 "목표 미달 전적으로 내 책임…뼈를 깎는 쇄신 약속"`,
        pressReactionBody: `진정성 있는 사과와 반성으로 구단주와 팬들의 분노를 상당 부분 누그러뜨렸습니다.`,
      },
      {
        id: 'protect',
        tone: '선수단 보호',
        text: '성적은 아쉬웠지만 젊은 선수들의 성장과 가능성을 확인했습니다. 선수단을 믿고 내년 반전을 만들겠습니다.',
        fanDelta: 1,
        ownerTrustDelta: 1,
        moraleDelta: 7,
        mediaDelta: 2,
        reputationDelta: 1,
        pressReactionHeadline: `[결산 회견] ${club} 단장 "성적 아쉽지만 선수단 가능성 확인…내년 반전 확신"`,
        pressReactionBody: `선수단을 감싸는 발언에 라커룸 사기는 지켜졌으나 일부 팬들은 아쉬움을 표했습니다.`,
      },
      {
        id: 'cautious',
        tone: '신중함',
        text: '전력·육성·재정 데이터를 전면 재진단해 비효율을 걷어내고 실질적인 전력 보강에 착수하겠습니다.',
        fanDelta: 3,
        ownerTrustDelta: 6,
        moraleDelta: 1,
        mediaDelta: 5,
        reputationDelta: 3,
        pressReactionHeadline: `[결산 회견] ${club} 단장 "구단 시스템 전면 재진단…실질 전력 보강 착수"`,
        pressReactionBody: `구체적이고 체계적인 개선 의지에 구단주가 다시 한번 신뢰를 보냈습니다.`,
      },
    ],
  },

  // 13. 타 구단 이직 및 경질 (1종)
  {
    templateId: 'GM_MOVE_1',
    triggerType: 'GM_TRANSFER_OR_FIRED',
    triggerLabel: '단장 거취 · 새 출발 기자회견',
    importance: 'major',
    reporterOutlet: 'KPB 스포츠 데일리',
    reporterName: '최유진 기자',
    buildQuestion: (club, gm, ctx) =>
      `${gm} 단장님, ${ctx.detailNote ?? `${club}에서의 새로운 도전`}을 앞둔 소감과 각오를 한 말씀 부탁드립니다.`,
    buildContextSummary: (club, ctx) => ctx.detailNote ?? `${club} 단장 거취 공식 회견`,
    buildChoices: (club, gm) => [
      {
        id: 'conf',
        tone: '자신감',
        text: '그동안 쌓아온 모든 프런트 경험과 노하우를 쏟아부어 새로운 성공 신화를 쓰겠습니다.',
        fanDelta: 5,
        ownerTrustDelta: 4,
        moraleDelta: 4,
        mediaDelta: 5,
        reputationDelta: 3,
        pressReactionHeadline: `[거취 회견] ${gm} 단장 "${club}에서 새로운 성공 신화 만들겠다"`,
        pressReactionBody: `강한 의지가 담긴 출사표가 팬들과 언론의 시선을 사로잡았습니다.`,
      },
      {
        id: 'accountable',
        tone: '책임 인정',
        text: '지난 시간의 성과와 시행착오를 모두 자산으로 삼아 더 성숙한 구단 운영을 보여드리겠습니다.',
        fanDelta: 4,
        ownerTrustDelta: 5,
        moraleDelta: 3,
        mediaDelta: 6,
        reputationDelta: 4,
        pressReactionHeadline: `[거취 회견] ${gm} 단장 "지난 경험 밑거름 삼아 한 단계 성숙한 프런트 약속"`,
        pressReactionBody: `성숙하고 겸허한 자세에 야구계 전반의 평판이 상승했습니다.`,
      },
      {
        id: 'neutral',
        tone: '원론적 답변',
        text: '말보다 행동과 결과로 팬 여러분의 기대에 보답하겠습니다.',
        fanDelta: 2,
        ownerTrustDelta: 3,
        moraleDelta: 2,
        mediaDelta: 3,
        reputationDelta: 2,
        pressReactionHeadline: `[거취 회견] ${gm} 단장 "말보다 결과로 증명하겠다"`,
        pressReactionBody: `간결하고 묵직한 각오로 기자회견을 마쳤습니다.`,
      },
    ],
  },
];

/**
 * 실제 게임 이벤트 발생 시 중복·스팸 없이 맥락 기반 언론 인터뷰 이벤트를 대기열에 등록합니다.
 */
export function queueMediaInterviewInPlace(
  career: CareerSave,
  triggerType: MediaInterviewTriggerType,
  ctx: MediaInterviewContext = {}
): MediaInterviewEvent | null {
  if (!Array.isArray(career.pendingMediaInterviews)) career.pendingMediaInterviews = [];
  if (!Array.isArray(career.mediaInterviewHistory)) career.mediaInterviewHistory = [];
  if (!Array.isArray(career.usedInterviewTemplateIds)) career.usedInterviewTemplateIds = [];

  const dateStr = getCareerCurrentIsoDate(career);
  // 동일 날짜·동일 트리거 중복 방지
  if (
    career.pendingMediaInterviews.some((ev) => ev.triggerType === triggerType && ev.date === dateStr) ||
    career.mediaInterviewHistory.some((ev) => ev.triggerType === triggerType && ev.date === dateStr)
  ) {
    return null;
  }

  const candidates = INTERVIEW_TEMPLATES.filter((t) => t.triggerType === triggerType);
  if (candidates.length === 0) return null;

  // 대기열 과밀 방지 (최대 4건, minor 인터뷰는 이미 2건 이상 대기 중이면 생략)
  if (career.pendingMediaInterviews.length >= 4) return null;
  const unused = candidates.filter((t) => !career.usedInterviewTemplateIds!.includes(t.templateId));
  const pool = unused.length > 0 ? unused : candidates;
  const pickIdx = (career.season * 17 + career.gamesPlayed * 7 + career.mediaInterviewHistory.length) % pool.length;
  const spec = pool[pickIdx];

  if (spec.importance === 'minor' && career.pendingMediaInterviews.length >= 2) {
    return null;
  }

  const clubName = KBO_TEAMS[career.playerTeamId]?.name ?? career.playerTeamId;
  const gmName = career.gmName || '단장';

  const event: MediaInterviewEvent = {
    id: `media-int-${career.season}-${triggerType}-${Date.now()}-${career.mediaInterviewHistory.length}`,
    templateId: spec.templateId,
    triggerType,
    triggerLabel: spec.triggerLabel,
    importance: spec.importance,
    season: career.season,
    date: dateStr,
    reporterOutlet: spec.reporterOutlet,
    reporterName: spec.reporterName,
    question: spec.buildQuestion(clubName, gmName, ctx),
    contextSummary: spec.buildContextSummary(clubName, ctx),
    choices: spec.buildChoices(clubName, gmName, ctx),
  };

  career.pendingMediaInterviews.unshift(event);
  if (!career.usedInterviewTemplateIds.includes(spec.templateId)) {
    career.usedInterviewTemplateIds.push(spec.templateId);
    if (career.usedInterviewTemplateIds.length > INTERVIEW_TEMPLATES.length) {
      career.usedInterviewTemplateIds = career.usedInterviewTemplateIds.slice(-6);
    }
  }
  return event;
}

/**
 * 언론 인터뷰 답변 확정:
 * - 팬 여론, 구단주 신뢰도, 선수단 사기(불만도), 언론 평가, 단장 평판에만 합리적 영향 반영
 * - 경기 결과나 선수 능력치/포텐셜은 절대 인위적으로 조작하지 않음!
 */
export function answerMediaInterview(
  career: CareerSave,
  interviewId: string,
  choiceId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave; resolved: MediaInterviewEvent } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const pending = next.pendingMediaInterviews ?? [];
  const idx = pending.findIndex((ev) => ev.id === interviewId);
  if (idx === -1) {
    throw new Error('대기 중인 언론 인터뷰를 찾을 수 없습니다.');
  }

  const ev = pending[idx];
  const choice = ev.choices.find((c) => c.id === choiceId);
  if (!choice) {
    throw new Error('유효하지 않은 인터뷰 답변 선택지입니다.');
  }

  const tid = next.playerTeamId;
  const dateStr = getCareerCurrentIsoDate(next);
  const gc = ensureGmCareerState(next);

  // 1) 팬 여론
  const ts = next.teams[tid];
  if (ts && choice.fanDelta !== 0) {
    ts.fanSentiment = clamp((ts.fanSentiment ?? 65) + choice.fanDelta, 5, 100);
  }
  // 2) 구단주 신뢰도
  if (next.ownerEval && choice.ownerTrustDelta !== 0) {
    next.ownerEval.ownerTrust = clamp(next.ownerEval.ownerTrust + choice.ownerTrustDelta, 5, 100);
  }
  // 3) 선수단 사기 (불만도만 소폭 조정 — 선수 능력치/경기결과 절대 조작 금지!)
  if (choice.moraleDelta !== 0) {
    for (const p of Object.values(next.players)) {
      if (
        p.teamId === tid &&
        !isMilitaryServing(p.militaryStatus) &&
        (p.rosterTier === '1군' || p.rosterTier === '2군')
      ) {
        p.dissatisfaction = clamp(Math.round((p.dissatisfaction ?? 18) - choice.moraleDelta), 0, 100);
        syncPlayerMoraleFromDissatisfaction(p);
      }
    }
  }
  // 4) 언론 평가 & 단장 평판
  gc.mediaEvaluation = clamp(gc.mediaEvaluation + choice.mediaDelta, 5, 100);
  gc.reputation = clamp(gc.reputation + choice.reputationDelta, 5, 100);
  gc.interviewCount = (gc.interviewCount ?? 0) + 1;

  const impactParts: string[] = [];
  if (choice.fanDelta !== 0) impactParts.push(`팬 여론 ${choice.fanDelta > 0 ? '+' : ''}${choice.fanDelta}`);
  if (choice.ownerTrustDelta !== 0) impactParts.push(`구단주 신뢰 ${choice.ownerTrustDelta > 0 ? '+' : ''}${choice.ownerTrustDelta}`);
  if (choice.moraleDelta !== 0) impactParts.push(`선수단 사기 ${choice.moraleDelta > 0 ? '+' : ''}${choice.moraleDelta}`);
  if (choice.mediaDelta !== 0) impactParts.push(`언론 평가 ${choice.mediaDelta > 0 ? '+' : ''}${choice.mediaDelta}`);
  if (choice.reputationDelta !== 0) impactParts.push(`단장 평판 ${choice.reputationDelta > 0 ? '+' : ''}${choice.reputationDelta}`);

  const resolved: MediaInterviewEvent = {
    ...ev,
    answeredChoiceId: choice.id,
    answeredTone: choice.tone,
    skipped: false,
    resolvedDate: dateStr,
    impactSummary: impactParts.join(' · ') || '변동 없음',
  };

  next.pendingMediaInterviews = pending.filter((x) => x.id !== interviewId);
  next.mediaInterviewHistory = [resolved, ...(next.mediaInterviewHistory ?? [])].slice(0, 60);

  // 뉴스 피드 기록
  next.newsFeed = [
    {
      id: `news-interview-${Date.now()}`,
      date: dateStr,
      season: next.season,
      category: '구단사건' as const,
      headline: choice.pressReactionHeadline,
      body: `${choice.pressReactionBody} (${ev.reporterOutlet} ${ev.reporterName} 인터뷰 · ${resolved.impactSummary})`,
      teamId: tid,
      isHighlight: ev.importance === 'major',
    },
    ...(next.newsFeed ?? []),
  ].slice(0, 180);

  next.transactionLogs.unshift({
    id: `tx-interview-${Date.now()}`,
    date: dateStr,
    type: '면담',
    teamId: tid,
    summary: `[언론 인터뷰] ${ev.triggerLabel} (${choice.tone}) — ${resolved.impactSummary}`,
  });

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, resolved };
}

/**
 * 중요도가 낮은 인터뷰 건너뛰기 (불필요한 강제 중단 방지)
 */
export function skipMediaInterview(
  career: CareerSave,
  interviewId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const pending = next.pendingMediaInterviews ?? [];
  const ev = pending.find((x) => x.id === interviewId);
  if (!ev) {
    throw new Error('건너뛸 언론 인터뷰를 찾을 수 없습니다.');
  }
  const resolved: MediaInterviewEvent = {
    ...ev,
    skipped: true,
    resolvedDate: getCareerCurrentIsoDate(next),
    impactSummary: '인터뷰 생략 (노코멘트)',
  };
  next.pendingMediaInterviews = pending.filter((x) => x.id !== interviewId);
  next.mediaInterviewHistory = [resolved, ...(next.mediaInterviewHistory ?? [])].slice(0, 60);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}
