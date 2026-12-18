import { PlayerAcquisitionInfo, TeamId, V18SeasonStatRecord } from '../types/kbo';

/**
 * 2026-12-13 전 구단 선수 정보 점검 결과 (KBO 공식 프로필·통산 기록·선수 이동 공시·2027 보류선수 명단 대조)
 * - 적용 로직: rosterAudit20261213.ts
 */
export const ROSTER_AUDIT_ID = 'audit-2026-12-13';

/** 군보류 공시 선수. 상무는 공식 입대·전역일, 그 외는 군보류 공시일부터 18개월로 계산한 추정 전역일 */
export const AUDIT_MILITARY_SERVING: readonly {
  id: string;
  teamId: TeamId;
  name: string;
  branch: '상무' | '현역';
  enlistDate: string;
  dischargeDate: string;
  returnSeason: number;
  returnRound: number;
}[] = [
  { id: "2026-LG-43", teamId: 'LG', name: '오도우', branch: '현역', enlistDate: '2026-12-05', dischargeDate: '2028-06-04', returnSeason: 2028, returnRound: 53 },
  { id: "v15-0010", teamId: 'LG', name: '윤승우', branch: '상무', enlistDate: '2026-04-27', dischargeDate: '2027-10-26', returnSeason: 2027, returnRound: 144 },
  { id: "v15-0056", teamId: 'LG', name: '차진결', branch: '상무', enlistDate: '2026-04-27', dischargeDate: '2027-10-26', returnSeason: 2027, returnRound: 144 },
  { id: "v15-0058", teamId: 'LG', name: '윤훈호', branch: '현역', enlistDate: '2026-11-30', dischargeDate: '2028-05-29', returnSeason: 2028, returnRound: 49 },
  { id: "2026-HH-46", teamId: '한화', name: '조범빈', branch: '현역', enlistDate: '2026-11-30', dischargeDate: '2028-05-29', returnSeason: 2028, returnRound: 49 },
  { id: "v15-0081", teamId: '한화', name: '백시형', branch: '현역', enlistDate: '2026-11-30', dischargeDate: '2028-05-29', returnSeason: 2028, returnRound: 49 },
  { id: "v15-0101", teamId: '한화', name: '양겸운', branch: '현역', enlistDate: '2026-11-30', dischargeDate: '2028-05-29', returnSeason: 2028, returnRound: 49 },
  { id: "v15-0107", teamId: '한화', name: '김호규', branch: '상무', enlistDate: '2026-04-27', dischargeDate: '2027-10-26', returnSeason: 2027, returnRound: 144 },
  { id: "v15-0122", teamId: '한화', name: '송용한', branch: '상무', enlistDate: '2026-04-27', dischargeDate: '2027-10-26', returnSeason: 2027, returnRound: 144 },
  { id: "v15-0136", teamId: 'SSG', name: '김유섭', branch: '현역', enlistDate: '2026-08-19', dischargeDate: '2028-02-18', returnSeason: 2028, returnRound: 0 },
  { id: "2026-SSG-60", teamId: 'SSG', name: '송영열', branch: '현역', enlistDate: '2026-12-05', dischargeDate: '2028-06-04', returnSeason: 2028, returnRound: 53 },
  { id: "v15-0152", teamId: 'SSG', name: '김세원', branch: '현역', enlistDate: '2026-05-20', dischargeDate: '2027-11-19', returnSeason: 2028, returnRound: 0 },
  { id: "2026-SSG-9", teamId: 'SSG', name: '김주한', branch: '현역', enlistDate: '2026-11-10', dischargeDate: '2028-05-09', returnSeason: 2028, returnRound: 33 },
  { id: "v15-0195", teamId: '삼성', name: '심민수', branch: '상무', enlistDate: '2026-04-27', dischargeDate: '2027-10-26', returnSeason: 2027, returnRound: 144 },
  { id: "v15-0218", teamId: '삼성', name: '전형호', branch: '현역', enlistDate: '2026-10-02', dischargeDate: '2028-04-01', returnSeason: 2028, returnRound: 4 },
  { id: "v15-0264", teamId: 'NC', name: '방서우', branch: '현역', enlistDate: '2026-10-02', dischargeDate: '2028-04-01', returnSeason: 2028, returnRound: 4 },
  { id: "2026-NC-46", teamId: 'NC', name: '김도식', branch: '현역', enlistDate: '2026-11-10', dischargeDate: '2028-05-09', returnSeason: 2028, returnRound: 33 },
  { id: "v15-0271", teamId: 'NC', name: '김나성', branch: '현역', enlistDate: '2026-10-02', dischargeDate: '2028-04-01', returnSeason: 2028, returnRound: 4 },
  { id: "v15-0307", teamId: 'NC', name: '고담엽', branch: '현역', enlistDate: '2026-10-02', dischargeDate: '2028-04-01', returnSeason: 2028, returnRound: 4 },
  { id: "v15-0316", teamId: 'KT', name: '김우', branch: '현역', enlistDate: '2026-08-14', dischargeDate: '2028-02-13', returnSeason: 2028, returnRound: 0 },
  { id: "v15-0324", teamId: 'KT', name: '심규완', branch: '현역', enlistDate: '2026-08-19', dischargeDate: '2028-02-18', returnSeason: 2028, returnRound: 0 },
  { id: "v15-0359", teamId: 'KT', name: '권준윤', branch: '현역', enlistDate: '2026-10-02', dischargeDate: '2028-04-01', returnSeason: 2028, returnRound: 4 },
  { id: "v15-0362", teamId: 'KT', name: '최규수', branch: '현역', enlistDate: '2026-10-02', dischargeDate: '2028-04-01', returnSeason: 2028, returnRound: 4 },
  { id: "v15-0422", teamId: '롯데', name: '김나빈', branch: '상무', enlistDate: '2026-04-27', dischargeDate: '2027-10-26', returnSeason: 2027, returnRound: 144 },
  { id: "2026-LT-95", teamId: '롯데', name: '정주재', branch: '현역', enlistDate: '2026-11-10', dischargeDate: '2028-05-09', returnSeason: 2028, returnRound: 33 },
  { id: "v15-0447", teamId: 'KIA', name: '전경겸', branch: '현역', enlistDate: '2026-11-30', dischargeDate: '2028-05-29', returnSeason: 2028, returnRound: 49 },
  { id: "2026-HT-58", teamId: 'KIA', name: '허석호', branch: '현역', enlistDate: '2026-11-30', dischargeDate: '2028-05-29', returnSeason: 2028, returnRound: 49 },
  { id: "v15-0464", teamId: 'KIA', name: '정휘규', branch: '상무', enlistDate: '2026-04-27', dischargeDate: '2027-10-26', returnSeason: 2027, returnRound: 144 },
  { id: "v15-0467", teamId: 'KIA', name: '윤현우', branch: '현역', enlistDate: '2026-12-10', dischargeDate: '2028-06-09', returnSeason: 2028, returnRound: 57 },
  { id: "v15-0505", teamId: '두산', name: '이은오', branch: '현역', enlistDate: '2026-10-13', dischargeDate: '2028-04-12', returnSeason: 2028, returnRound: 12 },
  { id: "v15-0515", teamId: '두산', name: '강기혁', branch: '현역', enlistDate: '2026-10-13', dischargeDate: '2028-04-12', returnSeason: 2028, returnRound: 12 },
  { id: "v15-0522", teamId: '두산', name: '강혁한', branch: '현역', enlistDate: '2026-06-19', dischargeDate: '2027-12-18', returnSeason: 2028, returnRound: 0 },
  { id: "v15-0556", teamId: '두산', name: '이로재', branch: '현역', enlistDate: '2026-09-18', dischargeDate: '2028-03-17', returnSeason: 2028, returnRound: 0 },
  { id: "v15-0562", teamId: '키움', name: '박휘우', branch: '현역', enlistDate: '2026-10-29', dischargeDate: '2028-04-28', returnSeason: 2028, returnRound: 25 },
  { id: "v15-0566", teamId: '키움', name: '송하오', branch: '현역', enlistDate: '2026-10-13', dischargeDate: '2028-04-12', returnSeason: 2028, returnRound: 12 },
  { id: "v15-0569", teamId: '키움', name: '권정철', branch: '현역', enlistDate: '2026-09-15', dischargeDate: '2028-03-14', returnSeason: 2028, returnRound: 0 },
  { id: "두산-육성-1-진동식", teamId: '두산', name: '진동식', branch: '현역', enlistDate: '2025-07-22', dischargeDate: '2027-01-21', returnSeason: 2027, returnRound: 0 },
  { id: "LG-육성-3-오영율", teamId: 'LG', name: '오영율', branch: '상무', enlistDate: '2026-04-27', dischargeDate: '2027-10-26', returnSeason: 2027, returnRound: 144 },
];

/** 상무 전역 후 2027 보류선수 명단에 복귀한 선수 (병역 '미확인' → '군필') */
export const AUDIT_MILITARY_COMPLETED: readonly string[] = [
  'reserve2027-LG-안정현',
  'reserve2027-NC-김윤범',
  'reserve2027-NC-이수하',
];

/** 이미 팀을 떠난 선수 */
export const AUDIT_DEPARTURES: readonly {
  id: string;
  teamId: TeamId;
  name: string;
  tier: 'FA' | '은퇴';
  date: string;
  note: string;
}[] = [
  { id: 'v15-0379', teamId: '롯데', name: '이세환', tier: '은퇴', date: '2026-11-30', note: '2026년 3월 김태혁으로 개명 · 2026시즌 현역 은퇴 (2027 보류선수 명단 제외)' },
  { id: 'v15-0386', teamId: '롯데', name: '서결호', tier: 'FA', date: '2026-07-16', note: '2026-07-16 KBO 자유계약선수 공시 (롯데 방출)' },
  { id: 'v15-0425', teamId: '롯데', name: '박건', tier: 'FA', date: '2026-07-16', note: '2026-07-16 KBO 자유계약선수 공시 (롯데 방출)' },
  { id: 'v15-0167', teamId: 'SSG', name: '안윤석', tier: '은퇴', date: '2026-06-17', note: '2026-06-17 KBO 임의해지 공시' },
  { id: 'v15-0375', teamId: 'KT', name: '최혁재', tier: '은퇴', date: '2026-11-05', note: '2026-11-05 KBO 임의해지 공시' },
  { id: 'KIA-육성-2-김민윤', teamId: 'KIA', name: '김민윤', tier: '은퇴', date: '2026-11-30', note: 'KBO 공식 홈페이지 은퇴 선수 분류 (2027 보류선수 명단 제외)' },
];

/** 능력치 재평가 (2026 1군·퓨처스 기록이 빠져 있던 선수) : [선수 ID, OVR 증분, POT 증분, 사유] */
export const AUDIT_RATING_CHANGES: readonly [string, number, number, string][] = [
  ['v15-0199', 20, 16, '2026 47경기 ERA 2.48 8홀드 반영'], // 김정훈(투)
  ['v15-0210', 13, 9, '2026 60경기 11홀드 ERA 6.02 반영'], // 김호규(우)
  ['reserve2027-한화-전로환', 14, 7, '2026 44경기 ERA 3.38 반영'],
  ['v15-0076', 8, 2, '2026 37경기 71⅓이닝 반영'], // 서예찬(2003)
  ['2026-HH-PJY-2002', 6, 1, '2026 17경기 50이닝 반영'], // 서예찬(2002)
  ['v15-0247', 10, 7, '2026 퓨처스 타율 .347 OPS .897 반영'], // 김정훈(타)
  ['2026-HH-43', -6, -3, '2026 실제 기록(25경기 타율 .216) 정정 반영'], // 방윤환
  ['v26-SS-KHJ', -2, -1, '2026 실제 기록(38경기 타율 .212) 정정 반영'], // 이대준
  ['reserve2027-키움-이율서', 3, 2, '2026 107경기 출전 반영'],
  ['reserve2027-NC-박동석', 4, 2, '2026 32경기 ERA 3.81 10홀드 반영'],
];

/** KBO 등록 포지션 정정 : [선수 ID, 기존, 정정, 보조 포지션] */
export const AUDIT_POSITION_CHANGES: readonly [string, '2B' | '3B', 'LF' | 'RF', ('2B' | '3B' | 'SS')[]][] = [
  ['v15-0432', '3B', 'LF', ['3B', '2B', 'SS']], // 정시영 롯데 (KBO 등록·보류명단 모두 외야수)
  ['v15-0183', '2B', 'RF', ['2B', '3B', 'SS']], // 오태종 SSG (KBO 등록·군보류 공시 외야수)
];

/** 등번호 정정 (KBO 등록 번호) : [선수 ID, 기존, 정정] */
export const AUDIT_UNIFORM_NUMBERS: readonly [string, number, number][] = [
  ["2026-SSG-5", 61, 5], // 이결섭(2004)
  ["2026-OB-101", 20, 101], // 이강수
  ["2026-OB-117", 24, 117], // 이서락
  ["2026-HH-PJY-2002", 105, 68], // 서예찬(2002)
  ["reserve2027-LG-김겸기", 11, 47], // 김겸기
  ["reserve2027-LG-이한범", 105, 40], // 이한범
  ["reserve2027-LG-전도우", 103, 46], // 전도우
  ["reserve2027-LG-신원교", 104, 64], // 신원교
  ["reserve2027-한화-전로환", 102, 28], // 전로환
  ["reserve2027-한화-노결규", 101, 4], // 노결규
  ["reserve2027-한화-이세웅", 103, 60], // 이세웅
  ["reserve2027-SSG-홍하열", 11, 61], // 홍하열
  ["reserve2027-SSG-강지한", 13, 68], // 강지한
  ["reserve2027-SSG-최하식", 102, 0], // 최하식
  ["reserve2027-SSG-이훈규", 105, 90], // 이훈규
  ["reserve2027-SSG-이로원", 103, 67], // 이로원
  ["reserve2027-SSG-강진철", 106, 62], // 강진철
  ["reserve2027-SSG-김대형", 104, 48], // 김대형
  ["reserve2027-SSG-방율건", 101, 66], // 방율건
  ["reserve2027-삼성-이시원", 33, 63], // 이시원
  ["reserve2027-삼성-홍도후", 5, 54], // 홍도후
  ["reserve2027-삼성-조훈우", 15, 56], // 조훈우
  ["reserve2027-삼성-권동완", 19, 64], // 권동완
  ["reserve2027-NC-강서영", 104, 15], // 강서영
  ["reserve2027-NC-배휘훈", 107, 28], // 배휘훈
  ["reserve2027-NC-김예윤", 103, 12], // 김예윤
  ["reserve2027-KT-천범찬", 16, 99], // 천범찬
  ["reserve2027-KT-김현건", 24, 57], // 김현건
  ["reserve2027-롯데-이종호", 107, 47], // 이종호
  ["reserve2027-롯데-정성서", 105, 66], // 정성서
  ["reserve2027-롯데-김선하", 108, 14], // 김선하
  ["reserve2027-롯데-이겸형", 104, 62], // 이겸형
  ["reserve2027-롯데-박주건", 101, 46], // 박주건
  ["reserve2027-롯데-심규완", 102, 69], // 심규완
  ["reserve2027-롯데-황태원", 106, 68], // 황태원
  ["reserve2027-KIA-김성", 19, 32], // 김성
  ["reserve2027-KIA-김성원", 21, 24], // 김성원
  ["reserve2027-KIA-송기교", 102, 28], // 송기교
  ["reserve2027-KIA-이휘완", 101, 6], // 이휘완
  ["reserve2027-키움-정결태", 11, 65], // 정결태
  ["reserve2027-키움-김수운", 105, 30], // 김수운
  ["reserve2027-키움-이율서", 102, 0], // 이율서
  ["reserve2027-키움-박결락", 104, 72], // 박결락
  ["reserve2027-키움-권은형", 106, 97], // 권은형
  ["LG-육성-4-김수오", 107, 0], // 김수오
  ["삼성-육성-2-권우겸", 102, 122], // 권우겸
  ["KT-육성-4-송훈건", 104, 106], // 송훈건
  ["키움-육성-1-김도운", 108, 59], // 김도운
];

export interface AuditBioFix {
  heightCm?: number;
  weightKg?: number;
  oldBody?: [number | null, number | null];
  school?: string;
  oldSchool?: string;
  acquisitionInfo?: PlayerAcquisitionInfo;
  oldAcquisitionLabel?: string | null;
  kboOfficialId?: string;
  oldKboOfficialId?: string;
}

/** 프로필 정정 (비어 있던 값 채움 + old* 값과 같을 때만 정정) */
export const AUDIT_BIO_FIXES: Readonly<Record<string, AuditBioFix>> = {
  "2026-LG-49": {"heightCm":187,"weightKg":92}, // 김원재 LG
  "2026-LG-43": {"heightCm":190,"weightKg":96}, // 오도우 LG
  "2026-LG-12": {"school":"선린인터넷고"}, // 김인우 LG
  "v15-0007": {"heightCm":187,"weightKg":89}, // 황혁한 LG
  "v15-0010": {"heightCm":174,"weightKg":75}, // 윤승우 LG
  "v15-0012": {"heightCm":184,"weightKg":98}, // 전경근 LG
  "v15-0014": {"school":"인천고","acquisitionInfo":{"type":"드래프트","draftYear":2015,"draftRound":3,"draftPick":30,"label":"2015 2차 3R 전체 30번"},"oldAcquisitionLabel":"2014 4R 전체 35번"}, // 최대현 LG
  "v15-0020": {"heightCm":190,"weightKg":102}, // 노찬민 LG
  "v15-0026": {"heightCm":183,"weightKg":85}, // 김범겸 LG
  "2026-LG-18": {"heightCm":193,"weightKg":99}, // 배호혁 LG
  "v15-0038": {"heightCm":175,"weightKg":91}, // 민혁락 LG
  "2026-LG-36": {"school":"야탑고"}, // 이인오 LG
  "v15-0043": {"heightCm":184,"weightKg":97}, // 박다락 LG
  "v15-0052": {"heightCm":187,"weightKg":90}, // 김원근 LG
  "2026-LG-5": {"school":"휘문고","acquisitionInfo":{"type":"드래프트","draftYear":2016,"draftRound":2,"draftPick":14,"label":"2016 2차 2R 전체 14번"},"oldAcquisitionLabel":"2017 7R 전체 67번"}, // 허도교 LG
  "v15-0056": {"heightCm":174,"weightKg":82}, // 차진결 LG
  "v15-0058": {"heightCm":186,"weightKg":90}, // 윤훈호 LG
  "2026-LG-55": {"school":"선린인터넷고"}, // 김훈율 LG
  "v15-0068": {"heightCm":186,"weightKg":123}, // 백다운 한화
  "v15-0076": {"heightCm":190,"weightKg":103}, // 서예찬(2003) 한화
  "v15-0077": {"heightCm":184,"weightKg":90}, // 하기성 한화
  "v15-0081": {"heightCm":187,"weightKg":82,"school":"공주고","acquisitionInfo":{"type":"드래프트","draftYear":2025,"draftRound":4,"draftPick":35,"label":"2025 4R 전체 35번 (KIA)"},"oldAcquisitionLabel":"2026 4라운드 전체 33번"}, // 백시형 한화
  "v15-0087": {"heightCm":190,"weightKg":89}, // 김상환 한화
  "2026-HH-66": {"school":"청주고-동아대","acquisitionInfo":{"type":"드래프트","draftYear":2015,"draftRound":7,"draftPick":64,"label":"2015 2차 7R 전체 64번"},"oldAcquisitionLabel":"2011 4R 전체 39번"}, // 최나빈 한화
  "v15-0091": {"heightCm":191,"weightKg":98}, // 이재수 한화
  "2026-HH-42": {"heightCm":185,"weightKg":90}, // 한승민 한화
  "v15-0098": {"heightCm":176,"weightKg":93}, // 김찬성 한화
  "2026-HH-50": {"school":"서울고"}, // 남정민 한화
  "v15-0101": {"heightCm":177,"weightKg":70}, // 양겸운 한화
  "v15-0107": {"heightCm":172,"weightKg":77}, // 김호규 한화
  "v15-0109": {"school":"효천고"}, // 차시한 한화
  "v15-0113": {"school":"경기상고","acquisitionInfo":{"type":"드래프트","draftYear":2025,"draftRound":3,"draftPick":22,"label":"2025 3R 전체 22번"},"oldAcquisitionLabel":"2025 7R 전체 68번"}, // 한규종 한화
  "2026-HH-25": {"school":"야탑고"}, // 배동범 한화
  "2026-HH-51": {"school":"북일고"}, // 양겸종 한화
  "v15-0118": {"school":"부산고"}, // 최강철 NC
  "v15-0122": {"heightCm":184,"weightKg":80}, // 송용한 한화
  "v15-0125": {"heightCm":184,"weightKg":85}, // 정윤호 한화
  "v15-0129": {"heightCm":188,"weightKg":88}, // 김호빈 SSG
  "v15-0132": {"heightCm":185,"weightKg":97,"school":"경기고"}, // 홍호엽 SSG
  "v15-0136": {"heightCm":184,"weightKg":80}, // 김유섭 SSG
  "v15-0138": {"heightCm":186,"weightKg":90}, // 최주철 SSG
  "2026-SSG-60": {"heightCm":180,"weightKg":81}, // 송영열 SSG
  "v15-0142": {"heightCm":185,"weightKg":90}, // 정건엽 SSG
  "v15-0151": {"heightCm":191,"weightKg":101}, // 한진규 SSG
  "v15-0152": {"heightCm":183,"weightKg":86}, // 김세원 SSG
  "v15-0158": {"heightCm":180,"weightKg":94}, // 강로열 SSG
  "v15-0161": {"heightCm":183,"weightKg":90}, // 권결교 SSG
  "2026-SSG-5": {"school":"북일고","acquisitionInfo":{"type":"드래프트","draftYear":2023,"draftRound":7,"draftPick":65,"label":"2023 7R 전체 65번"},"oldAcquisitionLabel":"2023 3R 전체 24번"}, // 이결섭(2004) SSG
  "v15-0167": {"heightCm":180,"weightKg":83}, // 안윤석 SSG
  "v15-0169": {"heightCm":170,"weightKg":65}, // 임건기 SSG
  "2026-SSG-65": {"school":"전주고","acquisitionInfo":{"type":"드래프트","draftYear":2025,"draftRound":6,"draftPick":58,"label":"2025 6R 전체 58번"},"oldAcquisitionLabel":"2025 3R 전체 28번"}, // 전진교 SSG
  "v15-0176": {"heightCm":180,"weightKg":90,"school":"유신고"}, // 이율 SSG
  "v15-0177": {"heightCm":180,"weightKg":95,"school":"대구고"}, // 장윤혁 SSG
  "2026-SSG-32": {"school":"인천고"}, // 정인규 SSG
  "v15-0181": {"school":"광주제일고"}, // 구승종 SSG
  "v15-0183": {"heightCm":183,"weightKg":75,"school":"세광고"}, // 오태종 SSG
  "2026-SSG-37": {"school":"청원고","acquisitionInfo":{"type":"드래프트","draftYear":2010,"draftRound":3,"draftPick":22,"label":"2010 3R 전체 22번 (롯데)"},"oldAcquisitionLabel":"2010 8R 전체 76번"}, // 김수현 SSG
  "2026-SSG-9": {"heightCm":187,"weightKg":90}, // 김주한 SSG
  "2026-SSG-49": {"heightCm":187,"weightKg":99}, // 서철완 SSG
  "v15-0191": {"school":"장충고"}, // 최경찬 SSG
  "v15-0195": {"heightCm":185,"weightKg":100}, // 심민수 삼성
  "2026-SS-67": {"heightCm":191,"weightKg":95}, // 황규철 삼성
  "2026-SS-62": {"school":"휘문고","acquisitionInfo":{"type":"드래프트","draftYear":2015,"draftPick":13,"label":"2015 2차 특별지명 전체 13번 (KT)"},"oldAcquisitionLabel":"2009 4R 전체 34번"}, // 박강엽 삼성
  "v15-0199": {"heightCm":187,"weightKg":101,"school":"부경고","acquisitionInfo":{"type":"드래프트","draftYear":2012,"draftRound":9,"draftPick":79,"label":"2012 9R 전체 79번 (넥센)"},"oldAcquisitionLabel":"2011 5R 전체 48번"}, // 김정훈(투) 삼성
  "v15-0210": {"heightCm":181,"weightKg":92,"school":"화순고","acquisitionInfo":{"type":"드래프트","draftYear":2010,"draftRound":2,"draftPick":16,"label":"2010 2R 전체 16번 (LG)"},"oldAcquisitionLabel":"2010 4R 전체 34번"}, // 김호규(우) 삼성
  "v15-0211": {"heightCm":183,"weightKg":102,"school":"대구상원고"}, // 김호규(좌) 삼성
  "v15-0214": {"heightCm":190,"weightKg":95}, // 유솔건 삼성
  "v15-0215": {"heightCm":184,"weightKg":87}, // 이한찬 삼성
  "v15-0218": {"heightCm":184,"weightKg":98}, // 전형호 삼성
  "v15-0222": {"heightCm":190,"weightKg":99}, // 이성재 삼성
  "v15-0229": {"heightCm":176,"weightKg":87}, // 김종진 삼성
  "FA2027-SS-성태훈": {"school":"대구고"}, // 성태훈 SSG
  "2026-SS-58": {"school":"라온고"}, // 박성석 삼성
  "v15-0247": {"heightCm":177,"weightKg":78,"school":"유신고"}, // 김정훈(타) 삼성
  "2026-SS-31": {"school":"부천고"}, // 김유겸 삼성
  "v15-0252": {"school":"광주동성고-인하대","acquisitionInfo":{"type":"드래프트","draftYear":2016,"draftRound":4,"draftPick":31,"label":"2016 2차 4R 전체 31번"},"oldAcquisitionLabel":"2012 7R 전체 70번"}, // 박용윤 삼성
  "2026-SS-34": {"school":"전주고"}, // 김현환 삼성
  "v15-0257": {"heightCm":182,"weightKg":88}, // 고성하 NC
  "v15-0271": {"heightCm":187,"weightKg":100}, // 김나성 NC
  "2026-NC-47": {"heightCm":180,"weightKg":81}, // 한선혁 NC
  "v15-0288": {"heightCm":181,"weightKg":88}, // 원석기 NC
  "v15-0307": {"heightCm":178,"weightKg":81}, // 고담엽 NC
  "v15-0316": {"heightCm":183,"weightKg":85}, // 김우 KT
  "v15-0318": {"heightCm":186,"weightKg":81}, // 양겸준 KT
  "v15-0319": {"heightCm":185,"weightKg":88}, // 한승율 KT
  "v15-0320": {"heightCm":193,"weightKg":97}, // 오도우 KT
  "v15-0324": {"heightCm":182,"weightKg":95}, // 심규완 KT
  "v15-0335": {"heightCm":183,"weightKg":83}, // 유태재 KT
  "2026-KT-64": {"heightCm":187,"weightKg":98,"school":"경남고"}, // 표승담 KT
  "v15-0339": {"heightCm":185,"weightKg":85}, // 송은혁 KT
  "v15-0342": {"heightCm":185,"weightKg":95}, // 하겸식 KT
  "2026-KT-16": {"heightCm":184,"weightKg":83}, // 박원환 KT
  "2026-KT-97": {"heightCm":180,"weightKg":96}, // 김예율 KT
  "v15-0358": {"school":"야탑고"}, // 김정완 KT
  "v15-0362": {"heightCm":180,"weightKg":75}, // 최규수 KT
  "2026-KT-53": {"school":"배재고"}, // 신기수 KT
  "v15-0369": {"school":"북일고"}, // 송우종 KT
  "2026-KT-23": {"school":"마산고"}, // 박강완 KT
  "2026-KT-67": {"school":"군산상고"}, // 최상영 KT
  "v15-0372": {"school":"마산고","acquisitionInfo":{"type":"드래프트","draftYear":2026,"draftRound":6,"draftPick":56,"label":"2026 6R 전체 56번"},"oldAcquisitionLabel":"2025 4R 전체 38번"}, // 곽태윤 KT
  "2026-KT-33": {"school":"휘문고-경희대","acquisitionInfo":{"type":"드래프트","draftYear":2017,"draftRound":10,"draftPick":94,"label":"2017 2차 10R 전체 94번 (KIA)"},"oldAcquisitionLabel":"2013 7R 전체 68번"}, // 이은진 KT
  "2026-KT-51": {"school":"광주제일고-단국대","acquisitionInfo":{"type":"드래프트","draftYear":2016,"draftRound":4,"draftPick":39,"label":"2016 2차 4R 전체 39번 (한화)"},"oldAcquisitionLabel":"2012 8R 전체 73번"}, // 이용영 KT
  "v15-0375": {"heightCm":179,"weightKg":84}, // 최혁재 KT
  "2026-KT-3": {"school":"서울고"}, // 이휘진 KT
  "2026-LT-35": {"heightCm":185,"weightKg":90,"school":"선린인터넷고"}, // 전휘열 롯데
  "v15-0383": {"school":"용마고"}, // 박세교 롯데
  "2026-LT-41": {"school":"경북고"}, // 김훈범 롯데
  "v15-0386": {"heightCm":181,"weightKg":92}, // 서결호 롯데
  "v15-0389": {"heightCm":182,"weightKg":106}, // 염도빈 롯데
  "v15-0398": {"heightCm":181,"weightKg":93}, // 김경민 롯데
  "v15-0406": {"heightCm":182,"weightKg":98}, // 김다서 롯데
  "2026-LT-32": {"heightCm":185,"weightKg":95}, // 손도환 롯데
  "v15-0422": {"heightCm":176,"weightKg":77}, // 김나빈 롯데
  "v15-0432": {"school":"충훈고","acquisitionInfo":{"type":"드래프트","draftYear":2020,"draftRound":3,"draftPick":23,"label":"2020 2차 3R 전체 23번 (LG)"},"oldAcquisitionLabel":"2013 5R 전체 50번"}, // 정시영 롯데
  "v15-0433": {"school":"마산고-동의대","acquisitionInfo":{"type":"드래프트","draftYear":2019,"draftRound":10,"draftPick":98,"label":"2019 2차 10R 전체 98번"},"oldAcquisitionLabel":"2015 4R 전체 37번"}, // 정시성 롯데
  "2026-LT-91": {"school":"야탑고"}, // 최하찬 롯데
  "2026-LT-8": {"school":"경주고-건국대"}, // 이하범 롯데
  "v15-0443": {"heightCm":183,"weightKg":87}, // 홍하열 KIA
  "2026-HT-21": {"heightCm":182,"weightKg":90}, // 정우현 KIA
  "v15-0447": {"heightCm":185,"weightKg":96}, // 전경겸 KIA
  "v15-0449": {"school":"장충고"}, // 김유석 KIA
  "v15-0450": {"heightCm":189,"weightKg":100,"school":"광남고"}, // 김유석(2007) KIA
  "v15-0455": {"heightCm":189,"weightKg":94}, // 문영규 KIA
  "v15-0456": {"heightCm":187,"weightKg":87}, // 손현오 KIA
  "2026-HT-19": {"heightCm":180,"weightKg":84}, // 박시환 KIA
  "2026-HT-66": {"heightCm":188,"weightKg":90}, // 김동기 KIA
  "2026-HT-58": {"heightCm":184,"weightKg":90}, // 허석호 KIA
  "v15-0461": {"heightCm":177,"weightKg":85}, // 배세락 KIA
  "v15-0464": {"heightCm":182,"weightKg":85}, // 정휘규 KIA
  "v15-0467": {"heightCm":183,"weightKg":90}, // 윤현우 KIA
  "2026-HT-3": {"school":"화순고"}, // 유선건 KIA
  "2026-HT-56": {"school":"배명고-인하대","acquisitionInfo":{"type":"드래프트","draftYear":2019,"draftRound":5,"draftPick":50,"label":"2019 2차 5R 전체 50번"},"oldAcquisitionLabel":"2015 8R 전체 72번"}, // 전휘결 KIA
  "2026-HT-23": {"heightCm":179,"weightKg":84}, // 한도우 KIA
  "v15-0493": {"heightCm":187,"weightKg":97}, // 장기한 KIA
  "2026-HT-47": {"school":"진흥고-연세대"}, // 우영엽 KIA
  "2026-HT-8": {"school":"인천고-건국대","acquisitionInfo":{"type":"드래프트","draftYear":2014,"draftRound":6,"draftPick":60,"label":"2014 2차 6R 전체 60번 (롯데)"},"oldAcquisitionLabel":"2010 3R 전체 25번"}, // 이겸식 KIA
  "v15-0499": {"heightCm":185,"weightKg":87,"school":"휘문고"}, // 윤수서 KIA
  "v15-0504": {"heightCm":183,"weightKg":90}, // 김결근 두산
  "v15-0505": {"heightCm":190,"weightKg":98}, // 이은오 두산
  "v15-0507": {"heightCm":183,"weightKg":84,"school":"인천고-여주대","acquisitionInfo":{"type":"육성선수","draftYear":2025,"wasDevelopmental":true,"label":"2025 육성선수 입단"},"oldAcquisitionLabel":"2023 3R 전체 21번"}, // 신예철 두산
  "2026-OB-56": {"heightCm":180,"weightKg":82}, // 이규재 두산
  "2026-OB-43": {"heightCm":188,"weightKg":90}, // 윤서하 두산
  "v15-0522": {"heightCm":177,"weightKg":83}, // 강혁한 두산
  "2026-OB-101": {"heightCm":191,"weightKg":91,"school":"서울고"}, // 이강수 두산
  "v15-0528": {"heightCm":185,"weightKg":84}, // 차한현 두산
  "2026-OB-26": {"heightCm":183,"weightKg":95}, // 유용완 두산
  "2026-OB-11": {"heightCm":193,"weightKg":100,"school":"군산상고"}, // 전강훈 두산
  "v15-0541": {"heightCm":188,"weightKg":100}, // 신기수 두산
  "2026-OB-117": {"heightCm":183,"weightKg":85}, // 이서락 두산
  "2026-OB-32": {"school":"휘문고"}, // 성인겸 두산
  "2026-OB-2": {"school":"휘문고"}, // 김태열 두산
  "2026-OB-66": {"heightCm":178,"weightKg":95}, // 김율근 두산
  "v15-0556": {"heightCm":182,"weightKg":100}, // 이로재 두산
  "2026-WO-21": {"school":"부산정보고-계명대","acquisitionInfo":{"type":"드래프트","draftYear":2021,"draftRound":3,"draftPick":29,"label":"2021 2차 3R 전체 29번"},"oldAcquisitionLabel":"2016 6R 전체 58번"}, // 이인오 키움
  "v15-0571": {"heightCm":181,"weightKg":90}, // 한건형 키움
  "2026-WO-12": {"school":"원주고"}, // 조도교 키움
  "2026-WO-23": {"heightCm":177,"weightKg":79}, // 김은환 키움
  "2026-WO-2": {"heightCm":181,"weightKg":80,"school":"경남고","oldSchool":"야탑고","acquisitionInfo":{"type":"드래프트","draftYear":2020,"draftRound":2,"draftPick":13,"label":"2020 2차 2R 전체 13번 (LG)"},"oldAcquisitionLabel":"2021 4라운드 전체 39순위","kboOfficialId":"50167"}, // 김진엽 키움
  "2026-WO-36": {"school":"서울고"}, // 박동교 키움
  "2026-WO-17": {"school":"덕수고"}, // 박율철 키움
  "v15-0619": {"school":"덕수고"}, // 최윤수 롯데
  "2026-WO-25": {"school":"개성고"}, // 윤찬호 키움
  "2026-HH-43": {"heightCm":177,"weightKg":82,"oldBody":[177,78]}, // 방윤환 한화
  "v26-SS-KHJ": {"heightCm":178,"weightKg":78,"oldBody":[180,78],"kboOfficialId":"51417","oldKboOfficialId":"51463"}, // 이대준 삼성
  "v26-WO-JJY": {"heightCm":187,"weightKg":83,"oldBody":[188,92]}, // 심담완 키움
  "v26-LT-JMR": {"heightCm":187,"weightKg":100,"oldBody":[188,95],"kboOfficialId":"54561","oldKboOfficialId":"54551"}, // 최겸한 롯데
  "2026-HH-PJY-2002": {"heightCm":184,"weightKg":87,"oldBody":[185,88]}, // 서예찬(2002) 한화
  "sangmu-real-삼성-1": {"heightCm":191,"weightKg":97,"school":"경북고"}, // 이진성 삼성
  "sangmu-real-삼성-2": {"heightCm":173,"weightKg":72,"school":"장안고-강릉영동대","acquisitionInfo":{"type":"육성선수","draftYear":2024,"wasDevelopmental":true,"label":"2024 육성선수 입단"},"oldAcquisitionLabel":"2022 3R 전체 24번"}, // 임동우 삼성
  "sangmu-real-한화-3": {"heightCm":186,"weightKg":96,"school":"유신고"}, // 이건철 한화
  "sangmu-real-한화-4": {"heightCm":174,"weightKg":65,"school":"장안고-강릉영동대","acquisitionInfo":{"type":"육성선수","draftYear":2022,"wasDevelopmental":true,"label":"2022 육성선수 입단"},"oldAcquisitionLabel":"2020 3R 전체 24번"}, // 박인웅 한화
  "sangmu-real-SSG-5": {"heightCm":185,"weightKg":90,"school":"동산고-부산과학기술대","acquisitionInfo":{"type":"드래프트","draftYear":2024,"draftRound":4,"draftPick":40,"label":"2024 4R 전체 40번"},"oldAcquisitionLabel":"2022 7R 전체 70번"}, // 김수근 SSG
  "sangmu-real-SSG-6": {"heightCm":187,"weightKg":92,"school":"휘문고-사이버한국외대","acquisitionInfo":{"type":"드래프트","draftYear":2024,"draftRound":7,"draftPick":70,"label":"2024 7R 전체 70번"},"oldAcquisitionLabel":"2022 6R 전체 58번"}, // 윤범식 SSG
  "sangmu-real-NC-7": {"heightCm":183,"weightKg":84,"school":"광주동성고-경성대","acquisitionInfo":{"type":"육성선수","draftYear":2024,"wasDevelopmental":true,"label":"2024 육성선수 입단"},"oldAcquisitionLabel":"2020 4R 전체 31번"}, // 김결근 NC
  "sangmu-real-NC-8": {"heightCm":174,"weightKg":77,"school":"경북고","acquisitionInfo":{"type":"드래프트","draftYear":2024,"draftRound":7,"draftPick":61,"label":"2024 7R 전체 61번"},"oldAcquisitionLabel":"2024 6R 전체 57번"}, // 박세빈 NC
  "sangmu-real-두산-9": {"heightCm":181,"weightKg":99,"school":"장안고-동강대","acquisitionInfo":{"type":"드래프트","draftYear":2024,"draftRound":5,"draftPick":42,"label":"2024 5R 전체 42번"},"oldAcquisitionLabel":"2022 6R 전체 58번"}, // 차진하 두산
  "sangmu-real-두산-10": {"heightCm":175,"weightKg":75,"school":"서울고","acquisitionInfo":{"type":"드래프트","draftYear":2024,"draftRound":2,"draftPick":12,"label":"2024 2R 전체 12번"},"oldAcquisitionLabel":"2024 8R 전체 79번"}, // 신윤성 두산
  "sangmu-real-키움-11": {"heightCm":173,"weightKg":80,"school":"경남고-성균관대","acquisitionInfo":{"type":"드래프트","draftYear":2024,"draftRound":4,"draftPick":39,"label":"2024 4R 전체 39번"},"oldAcquisitionLabel":"2020 6R 전체 60번"}, // 오나서 키움
  "sangmu-real-KT-13": {"heightCm":175,"weightKg":80,"school":"유신고"}, // 천동결 KT
  "sangmu-real-LG-14": {"heightCm":180,"weightKg":85,"school":"배재고"}, // 장동락 LG
  "sangmu-real-키움-24": {"heightCm":181,"weightKg":80,"school":"경기고-성균관대","acquisitionInfo":{"type":"육성선수","draftYear":2024,"wasDevelopmental":true,"label":"2024 육성선수 입단"},"oldAcquisitionLabel":"2019 4R 전체 37번"}, // 양인식 키움
};

/** KBO 공식 연도별 기록(2026까지)과 통산 합계. base = 정정 전 게임 기본 통산 값 */
export const AUDIT_OFFICIAL_RECORDS: Readonly<
  Record<string, { career: Record<string, number>; base: Record<string, number> | null; records: V18SeasonStatRecord[] }>
> = {
  "v15-0033": {"career":{"seasons":8,"G":131,"outs":1546,"W":27,"L":30,"SV":0,"HLD":7,"SO":387,"ER":268,"BB":174,"H":583},"base":{"seasons":2,"G":27,"outs":147,"W":0,"L":1,"SV":0,"HLD":3,"SO":35,"ER":31,"BB":26,"H":59},"records":[{"season":2018,"playerId":"68419","team":"삼성","G":8,"W":4,"L":1,"SV":0,"HLD":0,"IP":"28","H":30,"HR":5,"BB":8,"SO":25,"R":11,"ER":10,"ERA":3.21,"WHIP":1.36},{"season":2019,"playerId":"68419","team":"삼성","G":28,"W":6,"L":6,"SV":0,"HLD":2,"IP":"106 2/3","H":127,"HR":10,"BB":36,"SO":89,"R":67,"ER":57,"ERA":4.81,"WHIP":1.53},{"season":2020,"playerId":"68419","team":"삼성","G":26,"W":11,"L":6,"SV":0,"HLD":0,"IP":"146","H":131,"HR":12,"BB":51,"SO":123,"R":67,"ER":58,"ERA":3.58,"WHIP":1.25},{"season":2021,"playerId":"68419","team":"삼성","G":26,"W":5,"L":9,"SV":0,"HLD":2,"IP":"122 1/3","H":143,"HR":16,"BB":37,"SO":82,"R":66,"ER":62,"ERA":4.56,"WHIP":1.47},{"season":2023,"playerId":"68419","team":"삼성","G":15,"W":1,"L":7,"SV":0,"HLD":0,"IP":"63 1/3","H":90,"HR":9,"BB":16,"SO":33,"R":52,"ER":47,"ERA":6.68,"WHIP":1.67},{"season":2024,"playerId":"68419","team":"삼성","G":14,"W":0,"L":0,"SV":0,"HLD":1,"IP":"20","H":24,"HR":4,"BB":12,"SO":14,"R":15,"ER":14,"ERA":6.3,"WHIP":1.8},{"season":2025,"playerId":"68419","team":"LG","G":13,"W":0,"L":1,"SV":0,"HLD":2,"IP":"29","H":35,"HR":3,"BB":14,"SO":21,"R":17,"ER":17,"ERA":5.28,"WHIP":1.69},{"season":2026,"playerId":"68419","team":"LG","G":1,"W":0,"L":0,"SV":0,"HLD":0,"IP":"0","H":3,"HR":1,"BB":0,"SO":0,"R":3,"ER":3}]}, // 김민오
  "v15-0076": {"career":{"seasons":4,"G":47,"outs":275,"W":2,"L":5,"SV":0,"HLD":0,"SO":83,"ER":72,"BB":63,"H":86},"base":{"seasons":3,"G":55,"outs":176,"W":4,"L":4,"SV":5,"HLD":12,"SO":42,"ER":37,"BB":21,"H":55},"records":[{"season":2022,"playerId":"52731","team":"한화","G":5,"W":0,"L":1,"SV":0,"HLD":0,"IP":"11","H":13,"HR":1,"BB":8,"SO":10,"R":13,"ER":13,"ERA":10.64,"WHIP":1.91},{"season":2023,"playerId":"52731","team":"한화","G":4,"W":0,"L":0,"SV":0,"HLD":0,"IP":"4 1/3","H":2,"HR":0,"BB":8,"SO":7,"R":9,"ER":9,"ERA":18.69,"WHIP":2.31},{"season":2025,"playerId":"52731","team":"한화","G":1,"W":0,"L":0,"SV":0,"HLD":0,"IP":"5","H":3,"HR":0,"BB":6,"SO":3,"R":2,"ER":2,"ERA":3.6,"WHIP":1.8},{"season":2026,"playerId":"52731","team":"한화","G":37,"W":2,"L":4,"SV":0,"HLD":0,"IP":"71 1/3","H":68,"HR":11,"BB":41,"SO":63,"R":49,"ER":48,"ERA":6.06,"WHIP":1.53}]}, // 서예찬(2003)
  "v15-0176": {"career":{"seasons":22,"G":2459,"PA":10149,"AB":8487,"H":2430,"HR":538,"RBI":1681,"R":1560,"BB":1125,"SB":182},"base":{"seasons":21,"G":2388,"PA":9844,"AB":8232,"H":2352,"HR":518,"RBI":1624,"R":1515,"BB":0,"SB":0},"records":[{"season":2026,"playerId":"75847","team":"SSG","G":71,"PA":305,"AB":255,"R":45,"H":78,"B2":17,"B3":1,"HR":20,"RBI":57,"SB":3,"BB":37,"SO":66,"AVG":0.306,"OBP":0.397,"SLG":0.616,"OPS":1.013}]}, // 이율
  "v15-0199": {"career":{"seasons":11,"G":502,"outs":1702,"W":38,"L":26,"SV":27,"HLD":100,"SO":424,"ER":292,"BB":252,"H":590},"base":{"seasons":14,"G":259,"outs":829,"W":19,"L":17,"SV":0,"HLD":57,"SO":199,"ER":172,"BB":99,"H":260},"records":[{"season":2014,"playerId":"62360","team":"넥센","G":5,"W":0,"L":0,"SV":0,"HLD":0,"IP":"6","H":6,"HR":1,"BB":8,"SO":2,"R":4,"ER":4,"ERA":6,"WHIP":2.33},{"season":2015,"playerId":"62360","team":"넥센","G":22,"W":1,"L":1,"SV":0,"HLD":0,"IP":"50 1/3","H":56,"HR":7,"BB":30,"SO":32,"R":41,"ER":36,"ERA":6.44,"WHIP":1.71},{"season":2018,"playerId":"62360","team":"넥센","G":33,"W":2,"L":2,"SV":2,"HLD":1,"IP":"47 2/3","H":61,"HR":10,"BB":18,"SO":36,"R":33,"ER":32,"ERA":6.04,"WHIP":1.66},{"season":2019,"playerId":"62360","team":"키움","G":33,"W":8,"L":3,"SV":0,"HLD":3,"IP":"70","H":77,"HR":5,"BB":23,"SO":50,"R":36,"ER":35,"ERA":4.5,"WHIP":1.43},{"season":2020,"playerId":"62360","team":"키움","G":53,"W":7,"L":0,"SV":0,"HLD":10,"IP":"64","H":70,"HR":1,"BB":22,"SO":40,"R":34,"ER":30,"ERA":4.22,"WHIP":1.44},{"season":2021,"playerId":"62360","team":"키움","G":66,"W":4,"L":2,"SV":11,"HLD":15,"IP":"64 1/3","H":60,"HR":1,"BB":33,"SO":52,"R":26,"ER":23,"ERA":3.22,"WHIP":1.45},{"season":2022,"playerId":"62360","team":"키움","G":43,"W":3,"L":2,"SV":9,"HLD":10,"IP":"43","H":40,"HR":3,"BB":20,"SO":34,"R":18,"ER":15,"ERA":3.14,"WHIP":1.4},{"season":2023,"playerId":"62360","team":"삼성","G":71,"W":6,"L":7,"SV":3,"HLD":11,"IP":"63 1/3","H":74,"HR":8,"BB":43,"SO":40,"R":54,"ER":50,"ERA":7.11,"WHIP":1.85},{"season":2024,"playerId":"62360","team":"삼성","G":56,"W":3,"L":2,"SV":0,"HLD":23,"IP":"52 1/3","H":49,"HR":6,"BB":19,"SO":37,"R":24,"ER":23,"ERA":3.96,"WHIP":1.3},{"season":2025,"playerId":"62360","team":"삼성","G":73,"W":2,"L":6,"SV":2,"HLD":19,"IP":"66 1/3","H":66,"HR":8,"BB":26,"SO":74,"R":34,"ER":33,"ERA":4.48,"WHIP":1.39},{"season":2026,"playerId":"62360","team":"삼성","G":47,"W":2,"L":1,"SV":0,"HLD":8,"IP":"40","H":31,"HR":4,"BB":10,"SO":27,"R":16,"ER":11,"ERA":2.48,"WHIP":1.02}]}, // 김정훈(투)
  "v15-0202": {"career":{"seasons":1,"G":1,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":3,"BB":1,"H":3},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2026,"playerId":"56468","team":"삼성","G":1,"W":0,"L":0,"SV":0,"HLD":0,"IP":"0","H":3,"HR":1,"BB":1,"SO":0,"R":3,"ER":3}]}, // 최태엽
  "v15-0210": {"career":{"seasons":12,"G":498,"outs":1388,"W":27,"L":16,"SV":2,"HLD":86,"SO":380,"ER":249,"BB":201,"H":508},"base":{"seasons":15,"G":277,"outs":886,"W":21,"L":18,"SV":0,"HLD":61,"SO":213,"ER":184,"BB":106,"H":278},"records":[{"season":2015,"playerId":"60146","team":"LG","G":15,"W":0,"L":0,"SV":0,"HLD":0,"IP":"15 1/3","H":14,"HR":1,"BB":10,"SO":21,"R":10,"ER":10,"ERA":5.87,"WHIP":1.57},{"season":2016,"playerId":"60146","team":"LG","G":38,"W":3,"L":1,"SV":0,"HLD":3,"IP":"41","H":46,"HR":5,"BB":23,"SO":29,"R":28,"ER":25,"ERA":5.49,"WHIP":1.68},{"season":2017,"playerId":"60146","team":"삼성","G":30,"W":2,"L":0,"SV":0,"HLD":0,"IP":"31 2/3","H":36,"HR":9,"BB":22,"SO":25,"R":21,"ER":18,"ERA":5.12,"WHIP":1.83},{"season":2018,"playerId":"60146","team":"삼성","G":19,"W":1,"L":1,"SV":0,"HLD":2,"IP":"17","H":23,"HR":4,"BB":7,"SO":14,"R":15,"ER":15,"ERA":7.94,"WHIP":1.76},{"season":2019,"playerId":"60146","team":"삼성","G":34,"W":2,"L":1,"SV":0,"HLD":8,"IP":"37","H":28,"HR":2,"BB":11,"SO":31,"R":11,"ER":8,"ERA":1.95,"WHIP":1.05},{"season":2020,"playerId":"60146","team":"삼성","G":65,"W":1,"L":2,"SV":0,"HLD":14,"IP":"54 1/3","H":45,"HR":11,"BB":25,"SO":52,"R":22,"ER":21,"ERA":3.48,"WHIP":1.29},{"season":2021,"playerId":"60146","team":"삼성","G":21,"W":1,"L":1,"SV":0,"HLD":1,"IP":"17","H":30,"HR":6,"BB":8,"SO":7,"R":18,"ER":18,"ERA":9.53,"WHIP":2.24},{"season":2022,"playerId":"60146","team":"삼성","G":54,"W":0,"L":2,"SV":0,"HLD":13,"IP":"50","H":48,"HR":5,"BB":22,"SO":39,"R":26,"ER":26,"ERA":4.68,"WHIP":1.4},{"season":2023,"playerId":"60146","team":"삼성","G":60,"W":4,"L":4,"SV":0,"HLD":14,"IP":"60","H":68,"HR":5,"BB":15,"SO":42,"R":29,"ER":24,"ERA":3.6,"WHIP":1.38},{"season":2024,"playerId":"60146","team":"삼성","G":60,"W":6,"L":2,"SV":1,"HLD":9,"IP":"60 1/3","H":68,"HR":6,"BB":23,"SO":51,"R":31,"ER":30,"ERA":4.48,"WHIP":1.51},{"season":2025,"playerId":"60146","team":"삼성","G":42,"W":2,"L":1,"SV":0,"HLD":11,"IP":"35 2/3","H":43,"HR":9,"BB":11,"SO":29,"R":26,"ER":25,"ERA":6.31,"WHIP":1.51},{"season":2026,"playerId":"60146","team":"삼성","G":60,"W":5,"L":1,"SV":1,"HLD":11,"IP":"43 1/3","H":59,"HR":5,"BB":24,"SO":40,"R":32,"ER":29,"ERA":6.02,"WHIP":1.92}]}, // 김호규(우)
  "v15-0211": {"career":{"seasons":6,"G":209,"outs":1091,"W":14,"L":29,"SV":6,"HLD":28,"SO":324,"ER":204,"BB":175,"H":382},"base":{"seasons":6,"G":58,"outs":905,"W":17,"L":18,"SV":0,"HLD":0,"SO":223,"ER":151,"BB":109,"H":284},"records":[{"season":2021,"playerId":"51454","team":"삼성","G":41,"W":1,"L":4,"SV":0,"HLD":7,"IP":"39 1/3","H":35,"HR":3,"BB":23,"SO":46,"R":24,"ER":23,"ERA":5.26,"WHIP":1.47},{"season":2022,"playerId":"51454","team":"삼성","G":58,"W":2,"L":4,"SV":1,"HLD":14,"IP":"47 2/3","H":43,"HR":5,"BB":21,"SO":57,"R":28,"ER":24,"ERA":4.53,"WHIP":1.34},{"season":2023,"playerId":"51454","team":"삼성","G":48,"W":1,"L":5,"SV":5,"HLD":7,"IP":"43 1/3","H":41,"HR":6,"BB":29,"SO":37,"R":26,"ER":24,"ERA":4.98,"WHIP":1.62},{"season":2024,"playerId":"51454","team":"삼성","G":17,"W":6,"L":4,"SV":0,"HLD":0,"IP":"87 1/3","H":88,"HR":9,"BB":37,"SO":68,"R":44,"ER":41,"ERA":4.23,"WHIP":1.43},{"season":2025,"playerId":"51454","team":"삼성","G":25,"W":4,"L":9,"SV":0,"HLD":0,"IP":"101 1/3","H":121,"HR":10,"BB":46,"SO":74,"R":64,"ER":61,"ERA":5.42,"WHIP":1.65},{"season":2026,"playerId":"51454","team":"삼성","G":20,"W":0,"L":3,"SV":0,"HLD":0,"IP":"44 2/3","H":54,"HR":6,"BB":19,"SO":42,"R":33,"ER":31,"ERA":6.25,"WHIP":1.63}]}, // 김호규(좌)
  "v15-0230": {"career":{"seasons":5,"G":177,"PA":262,"AB":232,"H":54,"HR":2,"RBI":19,"R":18,"BB":23,"SB":0},"base":{"seasons":4,"G":176,"PA":262,"AB":232,"H":54,"HR":2,"RBI":19,"R":18,"BB":20,"SB":0},"records":[{"season":2022,"playerId":"69428","team":"삼성","G":3,"PA":4,"AB":4,"R":1,"H":3,"B2":1,"B3":0,"HR":0,"RBI":1,"SB":0,"BB":0,"SO":1,"AVG":0.75,"OBP":0.75,"SLG":1,"OPS":1.75},{"season":2023,"playerId":"69428","team":"삼성","G":23,"PA":33,"AB":28,"R":3,"H":4,"B2":0,"B3":0,"HR":0,"RBI":2,"SB":0,"BB":3,"SO":11,"AVG":0.143,"OBP":0.219,"SLG":0.143,"OPS":0.362},{"season":2024,"playerId":"69428","team":"삼성","G":95,"PA":166,"AB":145,"R":9,"H":36,"B2":4,"B3":0,"HR":1,"RBI":9,"SB":0,"BB":17,"SO":48,"AVG":0.248,"OBP":0.335,"SLG":0.297,"OPS":0.632},{"season":2025,"playerId":"69428","team":"삼성","G":55,"PA":59,"AB":55,"R":5,"H":11,"B2":3,"B3":0,"HR":1,"RBI":7,"SB":0,"BB":3,"SO":13,"AVG":0.2,"OBP":0.254,"SLG":0.309,"OPS":0.563},{"season":2026,"playerId":"69428","team":"삼성","G":1,"PA":0,"AB":0,"R":0,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":0,"AVG":0,"OBP":0,"SLG":0,"OPS":0}]}, // 김상결
  "v15-0247": {"career":{"seasons":8,"G":162,"PA":313,"AB":299,"H":60,"HR":5,"RBI":21,"R":18,"BB":7,"SB":2},"base":{"seasons":10,"G":370,"AB":1135,"H":244,"HR":16,"RBI":131,"R":130,"BB":125,"SB":84},"records":[{"season":2015,"playerId":"65040","team":"KT","G":22,"PA":44,"AB":43,"R":3,"H":9,"B2":1,"B3":0,"HR":1,"RBI":2,"SB":0,"BB":0,"SO":16,"AVG":0.209,"OBP":0.205,"SLG":0.302,"OPS":0.507},{"season":2020,"playerId":"65040","team":"KT","G":2,"PA":3,"AB":3,"R":0,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":1,"AVG":0,"OBP":0,"SLG":0,"OPS":0},{"season":2021,"playerId":"65040","team":"KT","G":44,"PA":91,"AB":87,"R":6,"H":20,"B2":4,"B3":1,"HR":1,"RBI":6,"SB":1,"BB":2,"SO":19,"AVG":0.23,"OBP":0.256,"SLG":0.333,"OPS":0.589},{"season":2022,"playerId":"65040","team":"KT","G":7,"PA":10,"AB":10,"R":0,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":2,"AVG":0,"OBP":0,"SLG":0,"OPS":0},{"season":2023,"playerId":"65040","team":"삼성","G":11,"PA":22,"AB":21,"R":0,"H":2,"B2":1,"B3":0,"HR":0,"RBI":1,"SB":0,"BB":0,"SO":9,"AVG":0.095,"OBP":0.095,"SLG":0.143,"OPS":0.238},{"season":2024,"playerId":"65040","team":"삼성","G":12,"PA":21,"AB":20,"R":2,"H":4,"B2":1,"B3":0,"HR":0,"RBI":1,"SB":0,"BB":0,"SO":3,"AVG":0.2,"OBP":0.238,"SLG":0.25,"OPS":0.488},{"season":2025,"playerId":"65040","team":"삼성","G":51,"PA":98,"AB":93,"R":4,"H":22,"B2":1,"B3":0,"HR":2,"RBI":8,"SB":1,"BB":3,"SO":24,"AVG":0.237,"OBP":0.26,"SLG":0.312,"OPS":0.572},{"season":2026,"playerId":"65040","team":"삼성","G":13,"PA":24,"AB":22,"R":3,"H":3,"B2":1,"B3":0,"HR":1,"RBI":3,"SB":0,"BB":2,"SO":7,"AVG":0.136,"OBP":0.208,"SLG":0.318,"OPS":0.526}]}, // 김정훈(타)
  "2026-WO-2": {"career":{"seasons":5,"G":349,"PA":1416,"AB":1244,"H":328,"HR":32,"RBI":153,"R":184,"BB":111,"SB":30},"base":{"seasons":5,"G":345,"AB":1132,"H":292,"HR":26,"RBI":166,"R":160,"BB":102,"SB":14},"records":[{"season":2021,"playerId":"50167","team":"LG","G":14,"PA":19,"AB":16,"R":3,"H":2,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":2,"BB":1,"SO":7,"AVG":0.125,"OBP":0.222,"SLG":0.125,"OPS":0.347},{"season":2023,"playerId":"50167","team":"키움","G":69,"PA":243,"AB":215,"R":32,"H":70,"B2":13,"B3":4,"HR":6,"RBI":36,"SB":3,"BB":19,"SO":53,"AVG":0.326,"OBP":0.39,"SLG":0.507,"OPS":0.897},{"season":2024,"playerId":"50167","team":"키움","G":115,"PA":537,"AB":473,"R":82,"H":126,"B2":19,"B3":3,"HR":13,"RBI":60,"SB":6,"BB":49,"SO":119,"AVG":0.266,"OBP":0.352,"SLG":0.402,"OPS":0.754},{"season":2025,"playerId":"50167","team":"키움","G":127,"PA":514,"AB":446,"R":55,"H":107,"B2":22,"B3":1,"HR":11,"RBI":45,"SB":15,"BB":37,"SO":115,"AVG":0.24,"OBP":0.337,"SLG":0.368,"OPS":0.705},{"season":2026,"playerId":"50167","team":"키움","G":24,"PA":103,"AB":94,"R":12,"H":23,"B2":9,"B3":1,"HR":2,"RBI":12,"SB":4,"BB":5,"SO":21,"AVG":0.245,"OBP":0.304,"SLG":0.426,"OPS":0.73}]}, // 김진엽
  "2026-HH-43": {"career":{"seasons":8,"G":772,"PA":2955,"AB":2525,"H":648,"HR":33,"RBI":232,"R":363,"BB":380,"SB":58},"base":{"seasons":3,"G":254,"PA":837,"AB":705,"H":163,"HR":6,"RBI":63,"R":102,"BB":120,"SB":17},"records":[{"season":2018,"playerId":"68743","team":"한화","G":98,"PA":227,"AB":201,"R":33,"H":50,"B2":5,"B3":3,"HR":4,"RBI":20,"SB":5,"BB":22,"SO":50,"AVG":0.249,"OBP":0.324,"SLG":0.363,"OPS":0.687},{"season":2019,"playerId":"68743","team":"한화","G":142,"PA":624,"AB":564,"R":83,"H":148,"B2":27,"B3":6,"HR":8,"RBI":57,"SB":14,"BB":48,"SO":101,"AVG":0.262,"OBP":0.317,"SLG":0.374,"OPS":0.691},{"season":2020,"playerId":"68743","team":"한화","G":79,"PA":303,"AB":254,"R":28,"H":63,"B2":9,"B3":2,"HR":3,"RBI":29,"SB":1,"BB":41,"SO":41,"AVG":0.248,"OBP":0.362,"SLG":0.335,"OPS":0.697},{"season":2021,"playerId":"68743","team":"한화","G":139,"PA":608,"AB":495,"R":85,"H":140,"B2":22,"B3":5,"HR":6,"RBI":39,"SB":19,"BB":105,"SO":105,"AVG":0.283,"OBP":0.407,"SLG":0.384,"OPS":0.791},{"season":2022,"playerId":"68743","team":"한화","G":140,"PA":601,"AB":508,"R":67,"H":139,"B2":20,"B3":2,"HR":8,"RBI":49,"SB":10,"BB":85,"SO":109,"AVG":0.274,"OBP":0.377,"SLG":0.368,"OPS":0.745},{"season":2023,"playerId":"68743","team":"한화","G":122,"PA":459,"AB":388,"R":50,"H":86,"B2":12,"B3":0,"HR":2,"RBI":30,"SB":6,"BB":62,"SO":73,"AVG":0.222,"OBP":0.333,"SLG":0.268,"OPS":0.601},{"season":2024,"playerId":"68743","team":"한화","G":27,"PA":78,"AB":64,"R":10,"H":11,"B2":3,"B3":1,"HR":1,"RBI":6,"SB":2,"BB":13,"SO":16,"AVG":0.172,"OBP":0.312,"SLG":0.297,"OPS":0.609},{"season":2026,"playerId":"68743","team":"한화","G":25,"PA":55,"AB":51,"R":7,"H":11,"B2":1,"B3":0,"HR":1,"RBI":2,"SB":1,"BB":4,"SO":12,"AVG":0.216,"OBP":0.273,"SLG":0.294,"OPS":0.567}]}, // 방윤환
  "v26-SS-KHJ": {"career":{"seasons":5,"G":357,"PA":1175,"AB":1035,"H":272,"HR":3,"RBI":89,"R":153,"BB":93,"SB":13},"base":{"seasons":3,"G":250,"PA":885,"AB":790,"H":206,"HR":4,"RBI":74,"R":108,"BB":77,"SB":13},"records":[{"season":2021,"playerId":"51417","team":"삼성","G":13,"PA":4,"AB":4,"R":2,"H":1,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":0,"AVG":0.25,"OBP":0.25,"SLG":0.25,"OPS":0.5},{"season":2022,"playerId":"51417","team":"삼성","G":118,"PA":422,"AB":363,"R":57,"H":100,"B2":19,"B3":4,"HR":0,"RBI":22,"SB":6,"BB":45,"SO":80,"AVG":0.275,"OBP":0.365,"SLG":0.35,"OPS":0.715},{"season":2023,"playerId":"51417","team":"삼성","G":109,"PA":479,"AB":433,"R":62,"H":119,"B2":10,"B3":6,"HR":3,"RBI":46,"SB":5,"BB":30,"SO":84,"AVG":0.275,"OBP":0.327,"SLG":0.346,"OPS":0.673},{"season":2024,"playerId":"51417","team":"삼성","G":79,"PA":205,"AB":183,"R":23,"H":41,"B2":10,"B3":1,"HR":0,"RBI":11,"SB":2,"BB":11,"SO":49,"AVG":0.224,"OBP":0.279,"SLG":0.29,"OPS":0.569},{"season":2026,"playerId":"51417","team":"삼성","G":38,"PA":65,"AB":52,"R":9,"H":11,"B2":4,"B3":0,"HR":0,"RBI":10,"SB":0,"BB":7,"SO":15,"AVG":0.212,"OBP":0.354,"SLG":0.288,"OPS":0.642}]}, // 이대준
  "2026-HH-PJY-2002": {"career":{"seasons":1,"G":17,"outs":150,"W":2,"L":8,"SV":0,"HLD":1,"SO":39,"ER":42,"BB":26,"H":53},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2026,"playerId":"56709","team":"한화","G":17,"W":2,"L":8,"SV":0,"HLD":1,"IP":"50","H":53,"HR":12,"BB":26,"SO":39,"R":44,"ER":42,"ERA":7.56,"WHIP":1.58}]}, // 서예찬(2002)
  "reserve2027-LG-김겸기": {"career":{"seasons":6,"G":130,"outs":1085,"W":23,"L":18,"SV":0,"HLD":8,"SO":238,"ER":185,"BB":140,"H":403},"base":{"seasons":6,"G":111,"outs":355,"W":8,"L":7,"SV":2,"HLD":24,"SO":85,"ER":71,"BB":43,"H":111},"records":[{"season":2020,"playerId":"50157","team":"LG","G":23,"W":2,"L":4,"SV":0,"HLD":2,"IP":"67 2/3","H":87,"HR":7,"BB":24,"SO":38,"R":50,"ER":47,"ERA":6.25,"WHIP":1.64},{"season":2021,"playerId":"50157","team":"LG","G":35,"W":7,"L":4,"SV":0,"HLD":1,"IP":"66 2/3","H":65,"HR":3,"BB":36,"SO":56,"R":37,"ER":33,"ERA":4.46,"WHIP":1.51},{"season":2022,"playerId":"50157","team":"LG","G":23,"W":8,"L":5,"SV":0,"HLD":0,"IP":"114 1/3","H":125,"HR":5,"BB":27,"SO":81,"R":46,"ER":42,"ERA":3.31,"WHIP":1.33},{"season":2023,"playerId":"50157","team":"LG","G":17,"W":6,"L":4,"SV":0,"HLD":0,"IP":"74 2/3","H":86,"HR":4,"BB":25,"SO":42,"R":35,"ER":35,"ERA":4.22,"WHIP":1.49},{"season":2024,"playerId":"50157","team":"LG","G":1,"W":0,"L":0,"SV":0,"HLD":0,"IP":"3","H":7,"HR":0,"BB":1,"SO":1,"R":4,"ER":4,"ERA":12,"WHIP":2.67},{"season":2026,"playerId":"50157","team":"LG","G":31,"W":0,"L":1,"SV":0,"HLD":5,"IP":"35 1/3","H":33,"HR":2,"BB":27,"SO":20,"R":25,"ER":24,"ERA":6.11,"WHIP":1.7}]}, // 김겸기
  "reserve2027-LG-이한범": {"career":{"seasons":3,"G":31,"outs":92,"W":1,"L":2,"SV":0,"HLD":1,"SO":33,"ER":13,"BB":17,"H":27},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2024,"playerId":"50904","team":"LG","G":27,"W":1,"L":2,"SV":0,"HLD":1,"IP":"26","H":26,"HR":4,"BB":16,"SO":28,"R":13,"ER":12,"ERA":4.15,"WHIP":1.62},{"season":2025,"playerId":"50904","team":"LG","G":2,"W":0,"L":0,"SV":0,"HLD":0,"IP":"1 2/3","H":0,"HR":0,"BB":1,"SO":2,"R":0,"ER":0,"ERA":0,"WHIP":0.6},{"season":2026,"playerId":"50904","team":"LG","G":2,"W":0,"L":0,"SV":0,"HLD":0,"IP":"3","H":1,"HR":0,"BB":0,"SO":3,"R":1,"ER":1,"ERA":3,"WHIP":0.33}]}, // 이한범
  "reserve2027-LG-김준범": {"career":{"seasons":5,"G":46,"outs":275,"W":1,"L":4,"SV":0,"HLD":1,"SO":48,"ER":50,"BB":57,"H":104},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2019,"playerId":"69168","team":"LG","G":3,"W":0,"L":0,"SV":0,"HLD":0,"IP":"2 2/3","H":9,"HR":1,"BB":0,"SO":1,"R":5,"ER":5,"ERA":16.88,"WHIP":3.38},{"season":2021,"playerId":"69168","team":"LG","G":21,"W":1,"L":1,"SV":0,"HLD":0,"IP":"50","H":48,"HR":7,"BB":32,"SO":30,"R":28,"ER":24,"ERA":4.32,"WHIP":1.6},{"season":2023,"playerId":"69168","team":"LG","G":6,"W":0,"L":1,"SV":0,"HLD":0,"IP":"11","H":12,"HR":0,"BB":8,"SO":4,"R":5,"ER":4,"ERA":3.27,"WHIP":1.82},{"season":2024,"playerId":"69168","team":"LG","G":8,"W":0,"L":1,"SV":0,"HLD":1,"IP":"16 1/3","H":15,"HR":1,"BB":8,"SO":8,"R":6,"ER":6,"ERA":3.31,"WHIP":1.41},{"season":2026,"playerId":"69168","team":"LG","G":8,"W":0,"L":1,"SV":0,"HLD":0,"IP":"11 2/3","H":20,"HR":1,"BB":9,"SO":5,"R":12,"ER":11,"ERA":8.49,"WHIP":2.49}]}, // 김준범
  "reserve2027-한화-전로환": {"career":{"seasons":6,"G":81,"outs":282,"W":3,"L":1,"SV":0,"HLD":4,"SO":57,"ER":57,"BB":53,"H":97},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2019,"playerId":"69645","team":"KIA","G":13,"W":0,"L":0,"SV":0,"HLD":0,"IP":"16 1/3","H":23,"HR":2,"BB":7,"SO":6,"R":16,"ER":14,"ERA":7.71,"WHIP":1.84},{"season":2021,"playerId":"69645","team":"KIA","G":9,"W":0,"L":0,"SV":0,"HLD":0,"IP":"14 1/3","H":9,"HR":1,"BB":13,"SO":5,"R":6,"ER":5,"ERA":3.14,"WHIP":1.53},{"season":2022,"playerId":"69645","team":"KIA","G":1,"W":0,"L":0,"SV":0,"HLD":0,"IP":"2","H":2,"HR":0,"BB":1,"SO":1,"R":0,"ER":0,"ERA":0,"WHIP":1.5},{"season":2023,"playerId":"69645","team":"한화","G":1,"W":0,"L":0,"SV":0,"HLD":0,"IP":"2","H":4,"HR":0,"BB":2,"SO":0,"R":5,"ER":4,"ERA":18,"WHIP":3},{"season":2024,"playerId":"69645","team":"한화","G":13,"W":0,"L":0,"SV":0,"HLD":0,"IP":"14","H":23,"HR":0,"BB":10,"SO":11,"R":18,"ER":17,"ERA":10.93,"WHIP":2.36},{"season":2026,"playerId":"69645","team":"한화","G":44,"W":3,"L":1,"SV":0,"HLD":4,"IP":"45 1/3","H":36,"HR":5,"BB":20,"SO":34,"R":18,"ER":17,"ERA":3.38,"WHIP":1.24}]}, // 전로환
  "reserve2027-한화-이세웅": {"career":{"seasons":1,"G":17,"PA":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":6,"BB":0,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2026,"playerId":"56708","team":"한화","G":17,"PA":0,"AB":0,"R":6,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":0,"AVG":0,"OBP":0,"SLG":0,"OPS":0}]}, // 이세웅
  "reserve2027-SSG-홍하열": {"career":{"seasons":1,"G":8,"outs":24,"W":0,"L":0,"SV":0,"HLD":0,"SO":6,"ER":10,"BB":15,"H":8},"base":{"seasons":3,"G":55,"outs":176,"W":4,"L":4,"SV":4,"HLD":12,"SO":42,"ER":37,"BB":21,"H":55},"records":[{"season":2026,"playerId":"52844","team":"SSG","G":8,"W":0,"L":0,"SV":0,"HLD":0,"IP":"8","H":8,"HR":1,"BB":15,"SO":6,"R":10,"ER":10,"ERA":11.25,"WHIP":2.88}]}, // 홍하열
  "reserve2027-SSG-강지한": {"career":{"seasons":1,"G":2,"outs":6,"W":0,"L":0,"SV":0,"HLD":0,"SO":2,"ER":2,"BB":3,"H":1},"base":{"seasons":1,"G":18,"outs":58,"W":1,"L":1,"SV":1,"HLD":4,"SO":14,"ER":12,"BB":7,"H":18},"records":[{"season":2026,"playerId":"54808","team":"SSG","G":2,"W":0,"L":0,"SV":0,"HLD":0,"IP":"2","H":1,"HR":0,"BB":3,"SO":2,"R":2,"ER":2,"ERA":9,"WHIP":2}]}, // 강지한
  "reserve2027-SSG-이훈규": {"career":{"seasons":1,"G":4,"outs":26,"W":0,"L":0,"SV":0,"HLD":0,"SO":9,"ER":8,"BB":6,"H":8},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2026,"playerId":"51702","team":"SSG","G":4,"W":0,"L":0,"SV":0,"HLD":0,"IP":"8 2/3","H":8,"HR":2,"BB":6,"SO":9,"R":8,"ER":8,"ERA":8.31,"WHIP":1.62}]}, // 이훈규
  "reserve2027-SSG-이로원": {"career":{"seasons":3,"G":25,"outs":91,"W":1,"L":1,"SV":0,"HLD":0,"SO":20,"ER":26,"BB":21,"H":44},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2021,"playerId":"50650","team":"KIA","G":3,"W":0,"L":1,"SV":0,"HLD":0,"IP":"6 1/3","H":11,"HR":3,"BB":7,"SO":6,"R":10,"ER":10,"ERA":14.21,"WHIP":2.84},{"season":2025,"playerId":"50650","team":"KT","G":7,"W":1,"L":0,"SV":0,"HLD":0,"IP":"9","H":13,"HR":0,"BB":2,"SO":5,"R":2,"ER":2,"ERA":2,"WHIP":1.67},{"season":2026,"playerId":"50650","team":"SSG","G":15,"W":0,"L":0,"SV":0,"HLD":0,"IP":"15","H":20,"HR":4,"BB":12,"SO":9,"R":14,"ER":14,"ERA":8.4,"WHIP":2.13}]}, // 이로원
  "reserve2027-SSG-최하식": {"career":{"seasons":1,"G":4,"outs":12,"W":0,"L":0,"SV":0,"HLD":0,"SO":3,"ER":10,"BB":9,"H":5},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2026,"playerId":"56808","team":"SSG","G":4,"W":0,"L":0,"SV":0,"HLD":0,"IP":"4","H":5,"HR":2,"BB":9,"SO":3,"R":10,"ER":10,"ERA":22.5,"WHIP":3.5}]}, // 최하식
  "reserve2027-SSG-김대형": {"career":{"seasons":2,"G":46,"PA":42,"AB":38,"H":7,"HR":0,"RBI":3,"R":8,"BB":4,"SB":1},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2023,"playerId":"53865","team":"SSG","G":8,"PA":2,"AB":2,"R":1,"H":1,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":1,"AVG":0.5,"OBP":0.5,"SLG":0.5,"OPS":1},{"season":2026,"playerId":"53865","team":"SSG","G":38,"PA":40,"AB":36,"R":7,"H":6,"B2":0,"B3":0,"HR":0,"RBI":3,"SB":1,"BB":4,"SO":10,"AVG":0.167,"OBP":0.25,"SLG":0.167,"OPS":0.417}]}, // 김대형
  "reserve2027-SSG-강진철": {"career":{"seasons":1,"G":19,"PA":33,"AB":31,"H":5,"HR":0,"RBI":3,"R":4,"BB":2,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2026,"playerId":"56811","team":"SSG","G":19,"PA":33,"AB":31,"R":4,"H":5,"B2":0,"B3":1,"HR":0,"RBI":3,"SB":0,"BB":2,"SO":12,"AVG":0.161,"OBP":0.212,"SLG":0.226,"OPS":0.438}]}, // 강진철
  "reserve2027-삼성-이시원": {"career":{"seasons":1,"G":6,"outs":45,"W":1,"L":1,"SV":0,"HLD":0,"SO":10,"ER":7,"BB":11,"H":11},"base":{"seasons":3,"G":55,"outs":176,"W":4,"L":4,"SV":1,"HLD":12,"SO":42,"ER":37,"BB":21,"H":55},"records":[{"season":2026,"playerId":"55420","team":"삼성","G":6,"W":1,"L":1,"SV":0,"HLD":0,"IP":"15","H":11,"HR":3,"BB":11,"SO":10,"R":7,"ER":7,"ERA":4.2,"WHIP":1.47}]}, // 이시원
  "reserve2027-삼성-조훈우": {"career":{"seasons":1,"G":62,"PA":96,"AB":82,"H":15,"HR":0,"RBI":2,"R":14,"BB":8,"SB":1},"base":{"seasons":4,"G":152,"AB":466,"H":100,"HR":7,"RBI":54,"R":54,"BB":51,"SB":0},"records":[{"season":2026,"playerId":"55425","team":"삼성","G":62,"PA":96,"AB":82,"R":14,"H":15,"B2":3,"B3":0,"HR":0,"RBI":2,"SB":1,"BB":8,"SO":22,"AVG":0.183,"OBP":0.28,"SLG":0.22,"OPS":0.5}]}, // 조훈우
  "reserve2027-NC-강서영": {"career":{"seasons":1,"G":12,"outs":44,"W":0,"L":1,"SV":0,"HLD":0,"SO":18,"ER":10,"BB":12,"H":15},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2026,"playerId":"54910","team":"NC","G":12,"W":0,"L":1,"SV":0,"HLD":0,"IP":"14 2/3","H":15,"HR":2,"BB":12,"SO":18,"R":16,"ER":10,"ERA":6.14,"WHIP":1.84}]}, // 강서영
  "reserve2027-NC-고용섭": {"career":{"seasons":7,"G":178,"outs":1509,"W":29,"L":32,"SV":0,"HLD":5,"SO":414,"ER":284,"BB":235,"H":538},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2019,"playerId":"69962","team":"NC","G":2,"W":0,"L":0,"SV":0,"HLD":0,"IP":"3","H":4,"HR":1,"BB":2,"SO":1,"R":3,"ER":3,"ERA":9,"WHIP":2},{"season":2020,"playerId":"69962","team":"NC","G":36,"W":9,"L":3,"SV":0,"HLD":0,"IP":"87 2/3","H":78,"HR":12,"BB":39,"SO":72,"R":37,"ER":36,"ERA":3.7,"WHIP":1.33},{"season":2021,"playerId":"69962","team":"NC","G":24,"W":8,"L":9,"SV":0,"HLD":0,"IP":"123 1/3","H":147,"HR":12,"BB":58,"SO":102,"R":83,"ER":81,"ERA":5.91,"WHIP":1.66},{"season":2022,"playerId":"69962","team":"NC","G":25,"W":5,"L":7,"SV":0,"HLD":0,"IP":"107 2/3","H":116,"HR":14,"BB":54,"SO":106,"R":67,"ER":54,"ERA":4.51,"WHIP":1.58},{"season":2023,"playerId":"69962","team":"NC","G":35,"W":4,"L":9,"SV":0,"HLD":0,"IP":"104 1/3","H":106,"HR":12,"BB":47,"SO":65,"R":64,"ER":56,"ERA":4.83,"WHIP":1.47},{"season":2024,"playerId":"69962","team":"NC","G":33,"W":2,"L":1,"SV":0,"HLD":4,"IP":"38 1/3","H":40,"HR":4,"BB":17,"SO":31,"R":27,"ER":25,"ERA":5.87,"WHIP":1.49},{"season":2026,"playerId":"69962","team":"NC","G":23,"W":1,"L":3,"SV":0,"HLD":1,"IP":"38 2/3","H":47,"HR":10,"BB":18,"SO":37,"R":29,"ER":29,"ERA":6.75,"WHIP":1.68}]}, // 고용섭
  "reserve2027-삼성-권동완": {"career":{"seasons":1,"G":7,"PA":2,"AB":2,"H":1,"HR":0,"RBI":1,"R":0,"BB":0,"SB":1},"base":{"seasons":1,"G":35,"AB":107,"H":23,"HR":1,"RBI":12,"R":12,"BB":10,"SB":2},"records":[{"season":2026,"playerId":"55417","team":"삼성","G":7,"PA":2,"AB":2,"R":0,"H":1,"B2":0,"B3":0,"HR":0,"RBI":1,"SB":1,"BB":0,"SO":0,"AVG":0.5,"OBP":0.5,"SLG":0.5,"OPS":1}]}, // 권동완
  "reserve2027-NC-박동석": {"career":{"seasons":5,"G":77,"outs":451,"W":6,"L":10,"SV":2,"HLD":10,"SO":114,"ER":93,"BB":91,"H":166},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2021,"playerId":"51948","team":"NC","G":2,"W":0,"L":0,"SV":0,"HLD":0,"IP":"1 2/3","H":3,"HR":0,"BB":4,"SO":1,"R":4,"ER":4,"ERA":21.6,"WHIP":4.2},{"season":2022,"playerId":"51948","team":"NC","G":10,"W":0,"L":1,"SV":0,"HLD":0,"IP":"22","H":33,"HR":4,"BB":13,"SO":19,"R":23,"ER":21,"ERA":8.59,"WHIP":2.09},{"season":2023,"playerId":"51948","team":"NC","G":24,"W":3,"L":4,"SV":0,"HLD":0,"IP":"67","H":60,"HR":5,"BB":44,"SO":50,"R":39,"ER":32,"ERA":4.3,"WHIP":1.55},{"season":2024,"playerId":"51948","team":"NC","G":9,"W":2,"L":3,"SV":0,"HLD":0,"IP":"33 2/3","H":42,"HR":5,"BB":14,"SO":26,"R":28,"ER":25,"ERA":6.68,"WHIP":1.66},{"season":2026,"playerId":"51948","team":"NC","G":32,"W":1,"L":2,"SV":2,"HLD":10,"IP":"26","H":28,"HR":0,"BB":16,"SO":18,"R":12,"ER":11,"ERA":3.81,"WHIP":1.69}]}, // 박동석
  "reserve2027-SSG-방율건": {"career":{"seasons":1,"G":6,"PA":13,"AB":11,"H":2,"HR":0,"RBI":0,"R":2,"BB":1,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2026,"playerId":"56807","team":"SSG","G":6,"PA":13,"AB":11,"R":2,"H":2,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":1,"SO":5,"AVG":0.182,"OBP":0.308,"SLG":0.182,"OPS":0.49}]}, // 방율건
  "reserve2027-KT-권용수": {"career":{"seasons":5,"G":77,"outs":338,"W":1,"L":6,"SV":0,"HLD":3,"SO":86,"ER":78,"BB":49,"H":161},"base":{"seasons":5,"G":92,"outs":294,"W":7,"L":6,"SV":4,"HLD":20,"SO":71,"ER":61,"BB":35,"H":92},"records":[{"season":2020,"playerId":"50726","team":"한화","G":1,"W":0,"L":0,"SV":0,"HLD":0,"IP":"1 2/3","H":3,"HR":1,"BB":2,"SO":2,"R":3,"ER":3,"ERA":16.2,"WHIP":3},{"season":2022,"playerId":"50726","team":"한화","G":7,"W":0,"L":0,"SV":0,"HLD":0,"IP":"15 2/3","H":25,"HR":0,"BB":4,"SO":12,"R":11,"ER":11,"ERA":6.32,"WHIP":1.85},{"season":2023,"playerId":"50726","team":"한화","G":47,"W":1,"L":4,"SV":0,"HLD":2,"IP":"70 2/3","H":81,"HR":6,"BB":31,"SO":55,"R":34,"ER":31,"ERA":3.95,"WHIP":1.58},{"season":2024,"playerId":"50726","team":"한화","G":18,"W":0,"L":2,"SV":0,"HLD":0,"IP":"22","H":45,"HR":2,"BB":10,"SO":14,"R":31,"ER":28,"ERA":11.45,"WHIP":2.5},{"season":2026,"playerId":"50726","team":"KT","G":4,"W":0,"L":0,"SV":0,"HLD":1,"IP":"2 2/3","H":7,"HR":1,"BB":2,"SO":3,"R":6,"ER":5,"ERA":16.88,"WHIP":3.38}]}, // 권용수
  "reserve2027-KT-천범찬": {"career":{"seasons":1,"G":3,"outs":7,"W":0,"L":0,"SV":0,"HLD":0,"SO":1,"ER":5,"BB":1,"H":7},"base":{"seasons":4,"G":74,"outs":237,"W":6,"L":5,"SV":0,"HLD":16,"SO":57,"ER":49,"BB":28,"H":74},"records":[{"season":2026,"playerId":"55010","team":"KT","G":3,"W":0,"L":0,"SV":0,"HLD":0,"IP":"2 1/3","H":7,"HR":1,"BB":1,"SO":1,"R":5,"ER":5,"ERA":19.29,"WHIP":3.43}]}, // 천범찬
  "reserve2027-NC-김예윤": {"career":{"seasons":1,"G":1,"PA":1,"AB":1,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2026,"playerId":"53989","team":"NC","G":1,"PA":1,"AB":1,"R":0,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":0,"AVG":0,"OBP":0,"SLG":0,"OPS":0}]}, // 김예윤
  "reserve2027-KT-심지락": {"career":{"seasons":3,"G":78,"PA":129,"AB":110,"H":28,"HR":0,"RBI":9,"R":15,"BB":11,"SB":0},"base":{"seasons":2,"G":72,"AB":221,"H":48,"HR":3,"RBI":25,"R":25,"BB":27,"SB":6},"records":[{"season":2023,"playerId":"53058","team":"KT","G":34,"PA":55,"AB":48,"R":6,"H":14,"B2":2,"B3":0,"HR":0,"RBI":6,"SB":0,"BB":3,"SO":11,"AVG":0.292,"OBP":0.333,"SLG":0.333,"OPS":0.666},{"season":2024,"playerId":"53058","team":"KT","G":43,"PA":74,"AB":62,"R":9,"H":14,"B2":2,"B3":0,"HR":0,"RBI":3,"SB":0,"BB":8,"SO":16,"AVG":0.226,"OBP":0.324,"SLG":0.258,"OPS":0.582},{"season":2026,"playerId":"53058","team":"KT","G":1,"PA":0,"AB":0,"R":0,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":0,"AVG":0,"OBP":0,"SLG":0,"OPS":0}]}, // 심지락
  "reserve2027-KT-김현건": {"career":{"seasons":2,"G":23,"PA":24,"AB":22,"H":2,"HR":0,"RBI":2,"R":3,"BB":1,"SB":0},"base":{"seasons":2,"G":54,"AB":166,"H":36,"HR":2,"RBI":19,"R":19,"BB":20,"SB":14},"records":[{"season":2023,"playerId":"53057","team":"KT","G":9,"PA":12,"AB":10,"R":2,"H":1,"B2":0,"B3":0,"HR":0,"RBI":1,"SB":0,"BB":1,"SO":3,"AVG":0.1,"OBP":0.25,"SLG":0.1,"OPS":0.35},{"season":2026,"playerId":"53057","team":"KT","G":14,"PA":12,"AB":12,"R":1,"H":1,"B2":0,"B3":0,"HR":0,"RBI":1,"SB":0,"BB":0,"SO":3,"AVG":0.083,"OBP":0.083,"SLG":0.083,"OPS":0.166}]}, // 김현건
  "reserve2027-롯데-정성서": {"career":{"seasons":4,"G":13,"outs":50,"W":0,"L":0,"SV":0,"HLD":0,"SO":11,"ER":14,"BB":7,"H":26},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2021,"playerId":"51586","team":"롯데","G":6,"W":0,"L":0,"SV":0,"HLD":0,"IP":"8","H":13,"HR":1,"BB":6,"SO":6,"R":10,"ER":10,"ERA":11.25,"WHIP":2.38},{"season":2022,"playerId":"51586","team":"롯데","G":1,"W":0,"L":0,"SV":0,"HLD":0,"IP":"1 2/3","H":3,"HR":0,"BB":0,"SO":2,"R":1,"ER":1,"ERA":5.4,"WHIP":1.8},{"season":2023,"playerId":"51586","team":"롯데","G":3,"W":0,"L":0,"SV":0,"HLD":0,"IP":"4 1/3","H":5,"HR":0,"BB":1,"SO":1,"R":1,"ER":1,"ERA":2.08,"WHIP":1.38},{"season":2026,"playerId":"51586","team":"롯데","G":3,"W":0,"L":0,"SV":0,"HLD":0,"IP":"2 2/3","H":5,"HR":0,"BB":0,"SO":2,"R":2,"ER":2,"ERA":6.75,"WHIP":1.88}]}, // 정성서
  "reserve2027-롯데-김선하": {"career":{"seasons":1,"G":6,"outs":32,"W":0,"L":1,"SV":0,"HLD":0,"SO":12,"ER":13,"BB":4,"H":22},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2026,"playerId":"55507","team":"롯데","G":6,"W":0,"L":1,"SV":0,"HLD":0,"IP":"10 2/3","H":22,"HR":1,"BB":4,"SO":12,"R":13,"ER":13,"ERA":10.97,"WHIP":2.44}]}, // 김선하
  "reserve2027-롯데-심규완": {"career":{"seasons":2,"G":42,"PA":47,"AB":45,"H":13,"HR":0,"RBI":3,"R":3,"BB":1,"SB":0},"base":{"seasons":14,"G":1256,"AB":4480,"H":1463,"HR":123,"RBI":678,"R":742,"BB":432,"SB":96},"records":[{"season":2025,"playerId":"55509","team":"롯데","G":6,"PA":3,"AB":3,"R":1,"H":2,"B2":0,"B3":0,"HR":0,"RBI":1,"SB":0,"BB":0,"SO":1,"AVG":0.667,"OBP":0.667,"SLG":0.667,"OPS":1.334},{"season":2026,"playerId":"55509","team":"롯데","G":36,"PA":44,"AB":42,"R":2,"H":11,"B2":2,"B3":0,"HR":0,"RBI":2,"SB":0,"BB":1,"SO":21,"AVG":0.262,"OBP":0.295,"SLG":0.31,"OPS":0.605}]}, // 심규완
  "reserve2027-롯데-이종호": {"career":{"seasons":1,"G":8,"outs":23,"W":0,"L":0,"SV":0,"HLD":0,"SO":7,"ER":1,"BB":1,"H":10},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2026,"playerId":"53540","team":"롯데","G":8,"W":0,"L":0,"SV":0,"HLD":0,"IP":"7 2/3","H":10,"HR":0,"BB":1,"SO":7,"R":1,"ER":1,"ERA":1.17,"WHIP":1.43}]}, // 이종호
  "reserve2027-롯데-황태원": {"career":{"seasons":1,"G":5,"PA":8,"AB":8,"H":1,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2026,"playerId":"55534","team":"롯데","G":5,"PA":8,"AB":8,"R":0,"H":1,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":3,"AVG":0.125,"OBP":0.125,"SLG":0.125,"OPS":0.25}]}, // 황태원
  "reserve2027-롯데-이겸형": {"career":{"seasons":1,"G":9,"outs":42,"W":0,"L":1,"SV":0,"HLD":0,"SO":14,"ER":10,"BB":10,"H":8},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2026,"playerId":"56540","team":"롯데","G":9,"W":0,"L":1,"SV":0,"HLD":0,"IP":"14","H":8,"HR":3,"BB":10,"SO":14,"R":11,"ER":10,"ERA":6.43,"WHIP":1.29}]}, // 이겸형
  "reserve2027-롯데-박주건": {"career":{"seasons":5,"G":33,"outs":309,"W":3,"L":7,"SV":0,"HLD":0,"SO":70,"ER":71,"BB":64,"H":116},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2019,"playerId":"68529","team":"롯데","G":1,"W":0,"L":1,"SV":0,"HLD":0,"IP":"2","H":7,"HR":0,"BB":3,"SO":0,"R":7,"ER":7,"ERA":31.5,"WHIP":5},{"season":2020,"playerId":"68529","team":"롯데","G":8,"W":3,"L":2,"SV":0,"HLD":0,"IP":"36 2/3","H":34,"HR":1,"BB":11,"SO":34,"R":25,"ER":19,"ERA":4.66,"WHIP":1.23},{"season":2021,"playerId":"68529","team":"롯데","G":16,"W":0,"L":3,"SV":0,"HLD":0,"IP":"57 2/3","H":65,"HR":2,"BB":43,"SO":31,"R":39,"ER":37,"ERA":5.77,"WHIP":1.87},{"season":2022,"playerId":"68529","team":"롯데","G":1,"W":0,"L":1,"SV":0,"HLD":0,"IP":"2/3","H":3,"HR":0,"BB":3,"SO":1,"R":4,"ER":4,"ERA":54,"WHIP":9},{"season":2026,"playerId":"68529","team":"롯데","G":7,"W":0,"L":0,"SV":0,"HLD":0,"IP":"6","H":7,"HR":0,"BB":4,"SO":4,"R":5,"ER":4,"ERA":6,"WHIP":1.83}]}, // 박주건
  "reserve2027-KIA-이휘완": {"career":{"seasons":1,"G":3,"PA":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":1,"BB":0,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2026,"playerId":"55631","team":"KIA","G":3,"PA":0,"AB":0,"R":1,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":0,"AVG":0,"OBP":0,"SLG":0,"OPS":0}]}, // 이휘완
  "reserve2027-두산-김기호": {"career":{"seasons":4,"G":55,"outs":476,"W":4,"L":9,"SV":0,"HLD":0,"SO":121,"ER":97,"BB":73,"H":176},"base":{"seasons":4,"G":74,"outs":237,"W":6,"L":5,"SV":6,"HLD":16,"SO":57,"ER":49,"BB":28,"H":74},"records":[{"season":2022,"playerId":"51230","team":"두산","G":10,"W":0,"L":0,"SV":0,"HLD":0,"IP":"16 2/3","H":23,"HR":5,"BB":9,"SO":13,"R":14,"ER":14,"ERA":7.56,"WHIP":1.92},{"season":2023,"playerId":"51230","team":"두산","G":18,"W":3,"L":6,"SV":0,"HLD":0,"IP":"78 1/3","H":73,"HR":5,"BB":35,"SO":59,"R":37,"ER":36,"ERA":4.14,"WHIP":1.38},{"season":2024,"playerId":"51230","team":"두산","G":14,"W":1,"L":3,"SV":0,"HLD":0,"IP":"50","H":67,"HR":6,"BB":21,"SO":35,"R":46,"ER":38,"ERA":6.84,"WHIP":1.76},{"season":2026,"playerId":"51230","team":"두산","G":13,"W":0,"L":0,"SV":0,"HLD":0,"IP":"13 2/3","H":13,"HR":4,"BB":8,"SO":14,"R":9,"ER":9,"ERA":5.93,"WHIP":1.54}]}, // 김기호
  "reserve2027-KIA-김성": {"career":{"seasons":1,"G":3,"outs":12,"W":0,"L":0,"SV":0,"HLD":0,"SO":1,"ER":4,"BB":3,"H":6},"base":{"seasons":1,"G":18,"outs":58,"W":1,"L":1,"SV":1,"HLD":4,"SO":14,"ER":12,"BB":7,"H":18},"records":[{"season":2026,"playerId":"56633","team":"KIA","G":3,"W":0,"L":0,"SV":0,"HLD":0,"IP":"4","H":6,"HR":2,"BB":3,"SO":1,"R":4,"ER":4,"ERA":9,"WHIP":2.25}]}, // 김성
  "reserve2027-두산-이다성": {"career":{"seasons":3,"G":46,"outs":141,"W":0,"L":0,"SV":1,"HLD":1,"SO":48,"ER":27,"BB":30,"H":45},"base":{"seasons":4,"G":74,"outs":237,"W":6,"L":5,"SV":3,"HLD":16,"SO":57,"ER":49,"BB":28,"H":74},"records":[{"season":2023,"playerId":"51097","team":"KT","G":31,"W":0,"L":0,"SV":1,"HLD":1,"IP":"33","H":30,"HR":4,"BB":20,"SO":35,"R":22,"ER":20,"ERA":5.45,"WHIP":1.52},{"season":2024,"playerId":"51097","team":"KT","G":8,"W":0,"L":0,"SV":0,"HLD":0,"IP":"7 1/3","H":9,"HR":1,"BB":7,"SO":8,"R":6,"ER":4,"ERA":4.91,"WHIP":2.18},{"season":2026,"playerId":"51097","team":"두산","G":7,"W":0,"L":0,"SV":0,"HLD":0,"IP":"6 2/3","H":6,"HR":0,"BB":3,"SO":5,"R":3,"ER":3,"ERA":4.05,"WHIP":1.35}]}, // 이다성
  "reserve2027-롯데-송한웅": {"career":{"seasons":3,"G":37,"PA":58,"AB":51,"H":9,"HR":0,"RBI":6,"R":7,"BB":2,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2023,"playerId":"53568","team":"롯데","G":19,"PA":47,"AB":40,"R":5,"H":6,"B2":1,"B3":0,"HR":0,"RBI":6,"SB":0,"BB":2,"SO":8,"AVG":0.15,"OBP":0.217,"SLG":0.175,"OPS":0.392},{"season":2024,"playerId":"53568","team":"롯데","G":3,"PA":2,"AB":2,"R":0,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":2,"AVG":0,"OBP":0,"SLG":0,"OPS":0},{"season":2026,"playerId":"53568","team":"롯데","G":15,"PA":9,"AB":9,"R":2,"H":3,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":2,"AVG":0.333,"OBP":0.333,"SLG":0.333,"OPS":0.666}]}, // 송한웅
  "reserve2027-두산-김예겸": {"career":{"seasons":3,"G":11,"PA":13,"AB":13,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"base":{"seasons":4,"G":160,"AB":491,"H":106,"HR":7,"RBI":57,"R":56,"BB":39,"SB":45},"records":[{"season":2021,"playerId":"51298","team":"두산","G":1,"PA":1,"AB":1,"R":0,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":1,"AVG":0,"OBP":0,"SLG":0,"OPS":0},{"season":2025,"playerId":"51298","team":"두산","G":6,"PA":7,"AB":7,"R":0,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":5,"AVG":0,"OBP":0,"SLG":0,"OPS":0},{"season":2026,"playerId":"51298","team":"두산","G":4,"PA":5,"AB":5,"R":0,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":2,"AVG":0,"OBP":0,"SLG":0,"OPS":0}]}, // 김예겸
  "reserve2027-키움-김수운": {"career":{"seasons":1,"G":7,"outs":22,"W":0,"L":0,"SV":0,"HLD":0,"SO":4,"ER":9,"BB":5,"H":11},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2026,"playerId":"56312","team":"키움","G":7,"W":0,"L":0,"SV":0,"HLD":0,"IP":"7 1/3","H":11,"HR":3,"BB":5,"SO":4,"R":9,"ER":9,"ERA":11.05,"WHIP":2.18}]}, // 김수운
  "reserve2027-키움-박결교": {"career":{"seasons":4,"G":55,"PA":105,"AB":97,"H":19,"HR":0,"RBI":7,"R":8,"BB":4,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2022,"playerId":"51303","team":"키움","G":13,"PA":14,"AB":12,"R":1,"H":1,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":1,"SO":8,"AVG":0.083,"OBP":0.154,"SLG":0.083,"OPS":0.237},{"season":2023,"playerId":"51303","team":"키움","G":33,"PA":82,"AB":76,"R":6,"H":17,"B2":1,"B3":0,"HR":0,"RBI":7,"SB":0,"BB":3,"SO":18,"AVG":0.224,"OBP":0.28,"SLG":0.237,"OPS":0.517},{"season":2024,"playerId":"51303","team":"키움","G":6,"PA":7,"AB":7,"R":1,"H":1,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":1,"AVG":0.143,"OBP":0.143,"SLG":0.143,"OPS":0.286},{"season":2026,"playerId":"51303","team":"키움","G":3,"PA":2,"AB":2,"R":0,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":0,"AVG":0,"OBP":0,"SLG":0,"OPS":0}]}, // 박결교
  "reserve2027-키움-하지우": {"career":{"seasons":5,"G":72,"outs":177,"W":2,"L":3,"SV":0,"HLD":5,"SO":49,"ER":50,"BB":64,"H":71},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2020,"playerId":"50036","team":"KT","G":4,"W":0,"L":0,"SV":0,"HLD":0,"IP":"5 2/3","H":9,"HR":1,"BB":5,"SO":3,"R":4,"ER":4,"ERA":6.35,"WHIP":2.47},{"season":2021,"playerId":"50036","team":"롯데","G":15,"W":1,"L":0,"SV":0,"HLD":0,"IP":"8 1/3","H":11,"HR":1,"BB":13,"SO":4,"R":11,"ER":10,"ERA":10.8,"WHIP":2.88},{"season":2022,"playerId":"50036","team":"롯데","G":13,"W":0,"L":0,"SV":0,"HLD":1,"IP":"9 2/3","H":9,"HR":1,"BB":20,"SO":6,"R":11,"ER":11,"ERA":10.24,"WHIP":3},{"season":2025,"playerId":"50036","team":"키움","G":29,"W":0,"L":3,"SV":0,"HLD":2,"IP":"24 2/3","H":29,"HR":3,"BB":17,"SO":26,"R":22,"ER":18,"ERA":6.57,"WHIP":1.86},{"season":2026,"playerId":"50036","team":"키움","G":11,"W":1,"L":0,"SV":0,"HLD":2,"IP":"10 2/3","H":13,"HR":1,"BB":9,"SO":10,"R":8,"ER":7,"ERA":5.91,"WHIP":2.06}]}, // 하지우
  "reserve2027-키움-권은형": {"career":{"seasons":2,"G":87,"PA":228,"AB":203,"H":45,"HR":0,"RBI":10,"R":21,"BB":20,"SB":4},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2025,"playerId":"55397","team":"키움","G":77,"PA":207,"AB":182,"R":20,"H":42,"B2":5,"B3":0,"HR":0,"RBI":10,"SB":4,"BB":20,"SO":59,"AVG":0.231,"OBP":0.304,"SLG":0.258,"OPS":0.562},{"season":2026,"playerId":"55397","team":"키움","G":10,"PA":21,"AB":21,"R":1,"H":3,"B2":1,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":8,"AVG":0.143,"OBP":0.143,"SLG":0.19,"OPS":0.333}]}, // 권은형
  "reserve2027-키움-박결락": {"career":{"seasons":1,"G":34,"PA":26,"AB":25,"H":3,"HR":0,"RBI":0,"R":2,"BB":0,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2026,"playerId":"54303","team":"키움","G":34,"PA":26,"AB":25,"R":2,"H":3,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":8,"AVG":0.12,"OBP":0.12,"SLG":0.12,"OPS":0.24}]}, // 박결락
  "reserve2027-키움-이율서": {"career":{"seasons":2,"G":129,"PA":350,"AB":312,"H":68,"HR":0,"RBI":24,"R":26,"BB":19,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2025,"playerId":"55371","team":"키움","G":22,"PA":24,"AB":20,"R":1,"H":2,"B2":0,"B3":0,"HR":0,"RBI":1,"SB":0,"BB":2,"SO":7,"AVG":0.1,"OBP":0.182,"SLG":0.1,"OPS":0.282},{"season":2026,"playerId":"55371","team":"키움","G":107,"PA":326,"AB":292,"R":25,"H":66,"B2":9,"B3":1,"HR":0,"RBI":23,"SB":0,"BB":17,"SO":78,"AVG":0.226,"OBP":0.28,"SLG":0.264,"OPS":0.544}]}, // 이율서
  "LG-육성-4-김수오": {"career":{"seasons":1,"G":7,"PA":7,"AB":7,"H":0,"HR":0,"RBI":0,"R":1,"BB":0,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2026,"playerId":"53103","team":"LG","G":7,"PA":7,"AB":7,"R":1,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":3,"AVG":0,"OBP":0,"SLG":0,"OPS":0}]}, // 김수오
  "sangmu-real-키움-24": {"career":{"seasons":3,"G":91,"PA":215,"AB":190,"H":42,"HR":4,"RBI":18,"R":20,"BB":21,"SB":2},"base":{"seasons":6,"G":192,"AB":589,"H":127,"HR":8,"RBI":67,"R":67,"BB":53,"SB":17},"records":[{"season":2024,"playerId":"54307","team":"키움","G":51,"PA":125,"AB":112,"R":12,"H":28,"B2":5,"B3":0,"HR":2,"RBI":11,"SB":2,"BB":10,"SO":36,"AVG":0.25,"OBP":0.306,"SLG":0.348,"OPS":0.654},{"season":2025,"playerId":"54307","team":"키움","G":24,"PA":53,"AB":46,"R":5,"H":8,"B2":1,"B3":0,"HR":2,"RBI":4,"SB":0,"BB":7,"SO":18,"AVG":0.174,"OBP":0.283,"SLG":0.326,"OPS":0.609},{"season":2026,"playerId":"54307","team":"키움","G":16,"PA":37,"AB":32,"R":3,"H":6,"B2":0,"B3":0,"HR":0,"RBI":3,"SB":0,"BB":4,"SO":9,"AVG":0.188,"OBP":0.278,"SLG":0.188,"OPS":0.466}]}, // 양인식
  "키움-육성-1-김도운": {"career":{"seasons":2,"G":20,"outs":68,"W":0,"L":0,"SV":0,"HLD":2,"SO":22,"ER":24,"BB":18,"H":28},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2025,"playerId":"55359","team":"키움","G":4,"W":0,"L":0,"SV":0,"HLD":0,"IP":"5 1/3","H":14,"HR":2,"BB":5,"SO":4,"R":12,"ER":12,"ERA":20.25,"WHIP":3.56},{"season":2026,"playerId":"55359","team":"키움","G":16,"W":0,"L":0,"SV":0,"HLD":2,"IP":"17 1/3","H":14,"HR":4,"BB":13,"SO":18,"R":12,"ER":12,"ERA":6.23,"WHIP":1.56}]}, // 김도운
  "reserve2027-LG-안정현": {"career":{"seasons":1,"G":17,"outs":37,"W":0,"L":0,"SV":0,"HLD":1,"SO":11,"ER":16,"BB":11,"H":19},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2024,"playerId":"54149","team":"LG","G":17,"W":0,"L":0,"SV":0,"HLD":1,"IP":"12 1/3","H":19,"HR":2,"BB":11,"SO":11,"R":18,"ER":16,"ERA":11.68,"WHIP":2.43}]}, // 안정현
  "reserve2027-LG-전도우": {"career":{"seasons":1,"G":1,"PA":1,"AB":1,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2022,"playerId":"68869","team":"SSG","G":1,"PA":1,"AB":1,"R":0,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":0,"AVG":0,"OBP":0,"SLG":0,"OPS":0}]}, // 전도우
  "reserve2027-LG-신원교": {"career":{"seasons":1,"G":19,"PA":4,"AB":4,"H":2,"HR":0,"RBI":0,"R":5,"BB":0,"SB":2},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2024,"playerId":"54164","team":"LG","G":19,"PA":4,"AB":4,"R":5,"H":2,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":2,"BB":0,"SO":1,"AVG":0.5,"OBP":0.5,"SLG":0.5,"OPS":1}]}, // 신원교
  "reserve2027-한화-노결규": {"career":{"seasons":0,"G":0,"PA":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[]}, // 노결규
  "reserve2027-삼성-홍도후": {"career":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"base":{"seasons":2,"G":37,"outs":118,"W":3,"L":2,"SV":1,"HLD":8,"SO":28,"ER":24,"BB":14,"H":37},"records":[]}, // 홍도후
  "reserve2027-NC-배휘훈": {"career":{"seasons":2,"G":55,"outs":243,"W":6,"L":7,"SV":0,"HLD":2,"SO":61,"ER":58,"BB":41,"H":103},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2023,"playerId":"53996","team":"NC","G":17,"W":3,"L":2,"SV":0,"HLD":0,"IP":"31 2/3","H":32,"HR":3,"BB":15,"SO":19,"R":22,"ER":17,"ERA":4.83,"WHIP":1.48},{"season":2024,"playerId":"53996","team":"NC","G":38,"W":3,"L":5,"SV":0,"HLD":2,"IP":"49 1/3","H":71,"HR":7,"BB":26,"SO":42,"R":41,"ER":41,"ERA":7.48,"WHIP":1.97}]}, // 배휘훈
  "reserve2027-NC-이수하": {"career":{"seasons":1,"G":2,"PA":2,"AB":2,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2024,"playerId":"53991","team":"NC","G":2,"PA":2,"AB":2,"R":0,"H":0,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":0,"AVG":0,"OBP":0,"SLG":0,"OPS":0}]}, // 이수하
  "reserve2027-NC-김윤범": {"career":{"seasons":3,"G":48,"PA":108,"AB":97,"H":19,"HR":10,"RBI":22,"R":13,"BB":11,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[{"season":2023,"playerId":"53992","team":"NC","G":12,"PA":18,"AB":15,"R":3,"H":5,"B2":1,"B3":0,"HR":1,"RBI":5,"SB":0,"BB":3,"SO":7,"AVG":0.333,"OBP":0.444,"SLG":0.6,"OPS":1.044},{"season":2024,"playerId":"53992","team":"NC","G":28,"PA":71,"AB":65,"R":8,"H":12,"B2":1,"B3":0,"HR":7,"RBI":14,"SB":0,"BB":6,"SO":29,"AVG":0.185,"OBP":0.254,"SLG":0.523,"OPS":0.777},{"season":2025,"playerId":"53992","team":"NC","G":8,"PA":19,"AB":17,"R":2,"H":2,"B2":0,"B3":0,"HR":2,"RBI":3,"SB":0,"BB":2,"SO":8,"AVG":0.118,"OBP":0.211,"SLG":0.471,"OPS":0.682}]}, // 김윤범
  "reserve2027-KIA-민현서": {"career":{"seasons":3,"G":9,"outs":84,"W":2,"L":2,"SV":0,"HLD":0,"SO":20,"ER":20,"BB":19,"H":32},"base":{"seasons":4,"G":74,"outs":237,"W":6,"L":5,"SV":5,"HLD":16,"SO":57,"ER":49,"BB":28,"H":74},"records":[{"season":2022,"playerId":"51143","team":"LG","G":1,"W":1,"L":0,"SV":0,"HLD":0,"IP":"5","H":5,"HR":0,"BB":4,"SO":4,"R":2,"ER":2,"ERA":3.6,"WHIP":1.8},{"season":2023,"playerId":"51143","team":"LG","G":7,"W":1,"L":2,"SV":0,"HLD":0,"IP":"21 2/3","H":25,"HR":1,"BB":12,"SO":14,"R":18,"ER":15,"ERA":6.23,"WHIP":1.71},{"season":2024,"playerId":"51143","team":"LG","G":1,"W":0,"L":0,"SV":0,"HLD":0,"IP":"1 1/3","H":2,"HR":1,"BB":3,"SO":2,"R":3,"ER":3,"ERA":20.25,"WHIP":3.75}]}, // 민현서
  "reserve2027-KIA-김성원": {"career":{"seasons":2,"G":7,"PA":20,"AB":20,"H":5,"HR":0,"RBI":1,"R":1,"BB":0,"SB":0},"base":{"seasons":4,"G":128,"AB":393,"H":84,"HR":6,"RBI":46,"R":45,"BB":43,"SB":18},"records":[{"season":2021,"playerId":"51640","team":"KIA","G":5,"PA":18,"AB":18,"R":1,"H":4,"B2":0,"B3":0,"HR":0,"RBI":0,"SB":0,"BB":0,"SO":6,"AVG":0.222,"OBP":0.222,"SLG":0.222,"OPS":0.444},{"season":2022,"playerId":"51640","team":"KIA","G":2,"PA":2,"AB":2,"R":0,"H":1,"B2":0,"B3":0,"HR":0,"RBI":1,"SB":0,"BB":0,"SO":0,"AVG":0.5,"OBP":0.5,"SLG":0.5,"OPS":1}]}, // 김성원
  "reserve2027-KIA-송기교": {"career":{"seasons":0,"G":0,"PA":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[]}, // 송기교
  "reserve2027-키움-정결태": {"career":{"seasons":2,"G":40,"outs":117,"W":2,"L":1,"SV":0,"HLD":3,"SO":20,"ER":23,"BB":7,"H":40},"base":{"seasons":9,"G":166,"outs":531,"W":12,"L":11,"SV":4,"HLD":37,"SO":127,"ER":110,"BB":64,"H":166},"records":[{"season":2021,"playerId":"50393","team":"키움","G":3,"W":0,"L":0,"SV":0,"HLD":0,"IP":"3","H":7,"HR":2,"BB":1,"SO":2,"R":3,"ER":3,"ERA":9,"WHIP":2.67},{"season":2024,"playerId":"50393","team":"키움","G":37,"W":2,"L":1,"SV":0,"HLD":3,"IP":"36","H":33,"HR":4,"BB":6,"SO":18,"R":20,"ER":20,"ERA":5,"WHIP":1.08}]}, // 정결태
  "LG-육성-3-오영율": {"career":{"seasons":1,"G":2,"outs":5,"W":0,"L":0,"SV":0,"HLD":0,"SO":2,"ER":1,"BB":0,"H":2},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2025,"playerId":"55122","team":"LG","G":2,"W":0,"L":0,"SV":0,"HLD":0,"IP":"1 2/3","H":2,"HR":2,"BB":0,"SO":2,"R":3,"ER":1,"ERA":5.4,"WHIP":1.2}]}, // 오영율
  "삼성-육성-1-최민열": {"career":{"seasons":1,"G":8,"outs":20,"W":0,"L":0,"SV":0,"HLD":0,"SO":3,"ER":1,"BB":4,"H":5},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2022,"playerId":"50411","team":"삼성","G":8,"W":0,"L":0,"SV":0,"HLD":0,"IP":"6 2/3","H":5,"HR":1,"BB":4,"SO":3,"R":3,"ER":1,"ERA":1.35,"WHIP":1.35}]}, // 최민열
  "삼성-육성-2-권우겸": {"career":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[]}, // 권우겸
  "KT-육성-4-송훈건": {"career":{"seasons":0,"G":0,"PA":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"base":{"seasons":0,"G":0,"AB":0,"H":0,"HR":0,"RBI":0,"R":0,"BB":0,"SB":0},"records":[]}, // 송훈건
  "KIA-육성-2-김민윤": {"career":{"seasons":2,"G":5,"outs":12,"W":0,"L":0,"SV":0,"HLD":0,"SO":4,"ER":5,"BB":3,"H":7},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2024,"playerId":"54645","team":"KIA","G":2,"W":0,"L":0,"SV":0,"HLD":0,"IP":"1","H":3,"HR":0,"BB":1,"SO":2,"R":2,"ER":1,"ERA":9,"WHIP":4},{"season":2025,"playerId":"54645","team":"KIA","G":3,"W":0,"L":0,"SV":0,"HLD":0,"IP":"3","H":4,"HR":0,"BB":2,"SO":2,"R":4,"ER":4,"ERA":12,"WHIP":2}]}, // 김민윤
  "두산-육성-1-진동식": {"career":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[]}, // 진동식
  "키움-육성-4-이한태": {"career":{"seasons":1,"G":4,"outs":12,"W":0,"L":0,"SV":0,"HLD":0,"SO":4,"ER":5,"BB":4,"H":5},"base":{"seasons":0,"G":0,"outs":0,"W":0,"L":0,"SV":0,"HLD":0,"SO":0,"ER":0,"BB":0,"H":0},"records":[{"season":2025,"playerId":"55300","team":"키움","G":4,"W":0,"L":0,"SV":0,"HLD":0,"IP":"4","H":5,"HR":0,"BB":4,"SO":4,"R":5,"ER":5,"ERA":11.25,"WHIP":2.25}]}, // 이한태
};
