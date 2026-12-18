import { PlayerAcquisitionInfo } from '../types/kbo';

/**
 * KBO 공식 홈페이지 선수 프로필로 확인한 실존 선수 정보 (2026-12-13 조회)
 * - 이전에는 이름만 확인돼 나이·입단 정보를 추정했던 보류선수 명단 추가 선수·육성선수
 * - 투타는 kboOfficialHandedness.ts 에서 관리
 * - 키움 오도우(포수)은 공식 프로필을 확인하지 못해 추정값 유지
 */
export interface VerifiedPlayerBio {
  /** 출생연도로 생성되던 기존 고유번호 유지 (구속·사진 등 permanentId 연결 보존) */
  permanentId: string;
  birthDate: string;
  heightCm: number;
  weightKg: number;
  school: string;
  acquisitionInfo: PlayerAcquisitionInfo;
}

export const VERIFIED_PLAYER_BIOS_BY_ID: Readonly<Record<string, VerifiedPlayerBio>> = {
  'reserve2027-LG-김겸기': { permanentId: 'KBO-PL-236131', birthDate: '2000-04-03', heightCm: 181, weightKg: 83, school: '진흥고', acquisitionInfo: { type: '드래프트', draftYear: 2020, draftRound: 1, draftPick: 3, label: '2020 2차 1R 전체 3번' } },
  'reserve2027-LG-김준범': { permanentId: 'KBO-PL-527373', birthDate: '2000-12-03', heightCm: 193, weightKg: 95, school: '부산고', acquisitionInfo: { type: '드래프트', draftYear: 2019, draftRound: 1, draftPick: 5, label: '2019 2차 1R 전체 5번' } },
  'reserve2027-LG-이한범': { permanentId: 'KBO-PL-973470', birthDate: '2001-03-09', heightCm: 191, weightKg: 93, school: '군산상고', acquisitionInfo: { type: '드래프트', draftYear: 2020, draftRound: 9, draftPick: 81, label: '2020 2차 9R 전체 81번 (NC)' } },
  'reserve2027-LG-안정현': { permanentId: 'KBO-PL-709032', birthDate: '2003-01-01', heightCm: 180, weightKg: 85, school: '유신고-고려대', acquisitionInfo: { type: '드래프트', draftYear: 2024, draftRound: 6, draftPick: 58, label: '2024 6R 전체 58번' } },
  'reserve2027-LG-전도우': { permanentId: 'KBO-PL-567378', birthDate: '1999-03-18', heightCm: 184, weightKg: 95, school: '성남고', acquisitionInfo: { type: '드래프트', draftYear: 2018, draftRound: 5, draftPick: 45, label: '2018 2차 5R 전체 45번 (SK)' } },
  'reserve2027-LG-신원교': { permanentId: 'KBO-PL-313317', birthDate: '2001-11-07', heightCm: 172, weightKg: 70, school: '충훈고-홍익대', acquisitionInfo: { type: '드래프트', draftYear: 2024, draftRound: 5, draftPick: 48, label: '2024 5R 전체 48번' } },
  'reserve2027-한화-전로환': { permanentId: 'KBO-PL-873946', birthDate: '2000-05-25', heightCm: 179, weightKg: 80, school: '성남고', acquisitionInfo: { type: '드래프트', draftYear: 2019, draftRound: 2, draftPick: 20, label: '2019 2차 2R 전체 20번 (KIA)' } },
  'reserve2027-한화-노결규': { permanentId: 'KBO-PL-466774', birthDate: '2005-11-29', heightCm: 180, weightKg: 78, school: '라온고', acquisitionInfo: { type: '드래프트', draftYear: 2025, draftRound: 7, draftPick: 62, label: '2025 7R 전체 62번' } },
  'reserve2027-한화-이세웅': { permanentId: 'KBO-PL-662857', birthDate: '2003-08-27', heightCm: 172, weightKg: 74, school: '장충고-사이버한국외대', acquisitionInfo: { type: '육성선수', draftYear: 2026, wasDevelopmental: true, label: '2026 육성선수 입단' } },
  'reserve2027-SSG-홍하열': { permanentId: 'KBO-PL-889725', birthDate: '2003-05-24', heightCm: 179, weightKg: 89, school: '백송고', acquisitionInfo: { type: '드래프트', draftYear: 2022, draftRound: 2, draftPick: 12, label: '2022 2차 2R 전체 12번' } },
  'reserve2027-SSG-강지한': { permanentId: 'KBO-PL-494803', birthDate: '2005-07-15', heightCm: 181, weightKg: 80, school: '충암고', acquisitionInfo: { type: '드래프트', draftYear: 2024, draftRound: 11, draftPick: 110, label: '2024 11R 전체 110번' } },
  'reserve2027-SSG-최하식': { permanentId: 'KBO-PL-892794', birthDate: '2007-02-03', heightCm: 179, weightKg: 81, school: '경남고', acquisitionInfo: { type: '드래프트', draftYear: 2026, draftRound: 8, draftPick: 75, label: '2026 8R 전체 75번' } },
  'reserve2027-SSG-이훈규': { permanentId: 'KBO-PL-318419', birthDate: '2002-05-19', heightCm: 180, weightKg: 86, school: '경기상고', acquisitionInfo: { type: '드래프트', draftYear: 2021, draftRound: 7, draftPick: 62, label: '2021 2차 7R 전체 62번 (한화)' } },
  'reserve2027-SSG-이로원': { permanentId: 'KBO-PL-645930', birthDate: '2001-12-19', heightCm: 192, weightKg: 105, school: '부산공고', acquisitionInfo: { type: '드래프트', draftYear: 2020, draftRound: 10, draftPick: 96, label: '2020 2차 10R 전체 96번 (KIA)' } },
  'reserve2027-SSG-강진철': { permanentId: 'KBO-PL-391027', birthDate: '2003-04-10', heightCm: 177, weightKg: 83, school: '장충고-고려대', acquisitionInfo: { type: '드래프트', draftYear: 2026, draftRound: 11, draftPick: 105, label: '2026 11R 전체 105번' } },
  'reserve2027-SSG-김대형': { permanentId: 'KBO-PL-489782', birthDate: '2004-03-07', heightCm: 180, weightKg: 75, school: '경남고', acquisitionInfo: { type: '드래프트', draftYear: 2023, draftRound: 3, draftPick: 25, label: '2023 3R 전체 25번' } },
  'reserve2027-SSG-방율건': { permanentId: 'KBO-PL-323757', birthDate: '2007-10-20', heightCm: 183, weightKg: 90, school: '덕수고', acquisitionInfo: { type: '드래프트', draftYear: 2026, draftRound: 7, draftPick: 65, label: '2026 7R 전체 65번' } },
  'reserve2027-삼성-이시원': { permanentId: 'KBO-PL-675954', birthDate: '2003-10-13', heightCm: 183, weightKg: 86, school: '강릉고-부산과학기술대', acquisitionInfo: { type: '육성선수', draftYear: 2025, wasDevelopmental: true, label: '2025 육성선수 입단' } },
  'reserve2027-삼성-홍도후': { permanentId: 'KBO-PL-921743', birthDate: '2004-02-28', heightCm: 187, weightKg: 78, school: '세광고', acquisitionInfo: { type: '드래프트', draftYear: 2023, draftRound: 3, draftPick: 23, label: '2023 3R 전체 23번' } },
  'reserve2027-삼성-조훈우': { permanentId: 'KBO-PL-274194', birthDate: '2002-12-30', heightCm: 176, weightKg: 75, school: '물금고-동원과학기술대', acquisitionInfo: { type: '육성선수', draftYear: 2025, wasDevelopmental: true, label: '2025 육성선수 입단' } },
  'reserve2027-삼성-권동완': { permanentId: 'KBO-PL-297812', birthDate: '2006-06-30', heightCm: 183, weightKg: 80, school: '북일고', acquisitionInfo: { type: '드래프트', draftYear: 2025, draftRound: 6, draftPick: 53, label: '2025 6R 전체 53번' } },
  'reserve2027-NC-강서영': { permanentId: 'KBO-PL-683719', birthDate: '2005-05-31', heightCm: 190, weightKg: 82, school: '경북고', acquisitionInfo: { type: '드래프트', draftYear: 2024, draftRound: 11, draftPick: 105, label: '2024 11R 전체 105번' } },
  'reserve2027-NC-고용섭': { permanentId: 'KBO-PL-731223', birthDate: '2000-08-09', heightCm: 191, weightKg: 102, school: '장충고', acquisitionInfo: { type: '드래프트', draftYear: 2019, draftRound: 1, draftPick: 7, label: '2019 2차 1R 전체 7번' } },
  'reserve2027-NC-박동석': { permanentId: 'KBO-PL-988731', birthDate: '2002-05-08', heightCm: 180, weightKg: 95, school: '서울디자인고', acquisitionInfo: { type: '드래프트', draftYear: 2021, draftRound: 2, draftPick: 16, label: '2021 2차 2R 전체 16번' } },
  'reserve2027-NC-배휘훈': { permanentId: 'KBO-PL-712361', birthDate: '2000-03-27', heightCm: 181, weightKg: 85, school: '경남고-성균관대', acquisitionInfo: { type: '드래프트', draftYear: 2023, draftRound: 6, draftPick: 54, label: '2023 6R 전체 54번' } },
  'reserve2027-NC-이수하': { permanentId: 'KBO-PL-959445', birthDate: '2003-10-11', heightCm: 181, weightKg: 91, school: '마산고', acquisitionInfo: { type: '드래프트', draftYear: 2023, draftRound: 3, draftPick: 24, label: '2023 3R 전체 24번' } },
  'reserve2027-NC-김예윤': { permanentId: 'KBO-PL-446086', birthDate: '2003-09-28', heightCm: 178, weightKg: 76, school: '마산고', acquisitionInfo: { type: '드래프트', draftYear: 2023, draftRound: 7, draftPick: 64, label: '2023 7R 전체 64번' } },
  'reserve2027-NC-김윤범': { permanentId: 'KBO-PL-853332', birthDate: '2004-04-26', heightCm: 181, weightKg: 90, school: '경북고', acquisitionInfo: { type: '드래프트', draftYear: 2023, draftRound: 2, draftPick: 14, label: '2023 2R 전체 14번' } },
  'reserve2027-KT-천범찬': { permanentId: 'KBO-PL-334040', birthDate: '2002-07-05', heightCm: 180, weightKg: 85, school: '배재고-동국대', acquisitionInfo: { type: '육성선수', draftYear: 2025, wasDevelopmental: true, label: '2025 육성선수 입단' } },
  'reserve2027-KT-권용수': { permanentId: 'KBO-PL-224198', birthDate: '2001-03-17', heightCm: 183, weightKg: 85, school: '부산고', acquisitionInfo: { type: '드래프트', draftYear: 2020, draftRound: 2, draftPick: 18, label: '2020 2차 2R 전체 18번 (한화)' } },
  'reserve2027-KT-김현건': { permanentId: 'KBO-PL-130312', birthDate: '2004-06-21', heightCm: 177, weightKg: 70, school: '경남고', acquisitionInfo: { type: '드래프트', draftYear: 2023, draftRound: 3, draftPick: 30, label: '2023 3R 전체 30번' } },
  'reserve2027-KT-심지락': { permanentId: 'KBO-PL-119845', birthDate: '2004-01-26', heightCm: 173, weightKg: 73, school: '장충고', acquisitionInfo: { type: '드래프트', draftYear: 2023, draftRound: 2, draftPick: 20, label: '2023 2R 전체 20번' } },
  'reserve2027-롯데-이종호': { permanentId: 'KBO-PL-171773', birthDate: '2004-04-16', heightCm: 188, weightKg: 90, school: '경북고', acquisitionInfo: { type: '드래프트', draftYear: 2023, draftRound: 4, draftPick: 33, label: '2023 4R 전체 33번' } },
  'reserve2027-롯데-정성서': { permanentId: 'KBO-PL-292326', birthDate: '2001-11-09', heightCm: 185, weightKg: 98, school: '경남고', acquisitionInfo: { type: '드래프트', draftYear: 2021, draftRound: 3, draftPick: 21, label: '2021 2차 3R 전체 21번' } },
  'reserve2027-롯데-김선하': { permanentId: 'KBO-PL-899139', birthDate: '2006-07-31', heightCm: 191, weightKg: 97, school: '경남고', acquisitionInfo: { type: '드래프트', draftYear: 2025, draftRound: 10, draftPick: 94, label: '2025 10R 전체 94번' } },
  'reserve2027-롯데-이겸형': { permanentId: 'KBO-PL-214461', birthDate: '2006-07-24', heightCm: 193, weightKg: 93, school: '성남고', acquisitionInfo: { type: '드래프트', draftYear: 2026, draftRound: 6, draftPick: 54, label: '2026 6R 전체 54번' } },
  'reserve2027-롯데-박주건': { permanentId: 'KBO-PL-259588', birthDate: '1998-12-19', heightCm: 196, weightKg: 97, school: '용마고', acquisitionInfo: { type: '드래프트', draftYear: 2018, draftRound: 1, draftPick: 3, label: '2018 2차 1R 전체 3번' } },
  'reserve2027-롯데-심규완': { permanentId: 'KBO-PL-816760', birthDate: '2003-02-01', heightCm: 183, weightKg: 92, school: '장충고-고려대', acquisitionInfo: { type: '육성선수', draftYear: 2025, wasDevelopmental: true, label: '2025 육성선수 입단' } },
  'reserve2027-롯데-송한웅': { permanentId: 'KBO-PL-334088', birthDate: '2004-11-16', heightCm: 185, weightKg: 88, school: '세광고', acquisitionInfo: { type: '드래프트', draftYear: 2023, draftRound: 5, draftPick: 43, label: '2023 5R 전체 43번' } },
  'reserve2027-롯데-황태원': { permanentId: 'KBO-PL-433048', birthDate: '2005-03-24', heightCm: 186, weightKg: 92, school: '신일고', acquisitionInfo: { type: '육성선수', draftYear: 2025, wasDevelopmental: true, label: '2025 육성선수 입단' } },
  'reserve2027-KIA-민현서': { permanentId: 'KBO-PL-928627', birthDate: '2002-10-14', heightCm: 182, weightKg: 84, school: '충암고', acquisitionInfo: { type: '드래프트', draftYear: 2021, draftRound: 1, label: '2021 1차지명 (LG)' } },
  'reserve2027-KIA-김성': { permanentId: 'KBO-PL-274047', birthDate: '2007-07-13', heightCm: 180, weightKg: 86, school: '제물포고', acquisitionInfo: { type: '드래프트', draftYear: 2026, draftRound: 6, draftPick: 60, label: '2026 6R 전체 60번' } },
  'reserve2027-KIA-김성원': { permanentId: 'KBO-PL-940497', birthDate: '2002-01-23', heightCm: 187, weightKg: 94, school: '신일고', acquisitionInfo: { type: '드래프트', draftYear: 2021, draftRound: 4, draftPick: 34, label: '2021 2차 4R 전체 34번' } },
  'reserve2027-KIA-송기교': { permanentId: 'KBO-PL-518668', birthDate: '2007-10-05', heightCm: 190, weightKg: 88, school: '덕수고', acquisitionInfo: { type: '드래프트', draftYear: 2026, draftRound: 7, draftPick: 70, label: '2026 7R 전체 70번' } },
  'reserve2027-KIA-이휘완': { permanentId: 'KBO-PL-715809', birthDate: '2006-04-20', heightCm: 174, weightKg: 75, school: '전주고', acquisitionInfo: { type: '드래프트', draftYear: 2025, draftRound: 9, draftPick: 85, label: '2025 9R 전체 85번' } },
  'reserve2027-두산-김기호': { permanentId: 'KBO-PL-158012', birthDate: '2002-02-14', heightCm: 190, weightKg: 90, school: '선린인터넷고', acquisitionInfo: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 10, label: '2021 2차 1R 전체 10번' } },
  'reserve2027-두산-이다성': { permanentId: 'KBO-PL-909892', birthDate: '2002-08-18', heightCm: 177, weightKg: 83, school: '광주동성고', acquisitionInfo: { type: '드래프트', draftYear: 2021, draftRound: 5, draftPick: 45, label: '2021 2차 5R 전체 45번 (KT)' } },
  'reserve2027-두산-김예겸': { permanentId: 'KBO-PL-924109', birthDate: '2002-11-18', heightCm: 186, weightKg: 98, school: '부산고', acquisitionInfo: { type: '드래프트', draftYear: 2021, draftRound: 8, draftPick: 80, label: '2021 2차 8R 전체 80번' } },
  'reserve2027-키움-정결태': { permanentId: 'KBO-PL-696935', birthDate: '1997-05-16', heightCm: 178, weightKg: 83, school: '휘문고-홍익대', acquisitionInfo: { type: '드래프트', draftYear: 2020, draftRound: 10, draftPick: 97, label: '2020 2차 10R 전체 97번' } },
  'reserve2027-키움-하지우': { permanentId: 'KBO-PL-646946', birthDate: '2001-12-14', heightCm: 180, weightKg: 80, school: '설악고', acquisitionInfo: { type: '드래프트', draftYear: 2020, draftRound: 3, draftPick: 22, label: '2020 2차 3R 전체 22번 (KT)' } },
  'reserve2027-키움-김수운': { permanentId: 'KBO-PL-459075', birthDate: '2007-07-19', heightCm: 190, weightKg: 90, school: '배명고', acquisitionInfo: { type: '드래프트', draftYear: 2026, draftRound: 6, draftPick: 51, label: '2026 6R 전체 51번' } },
  'reserve2027-키움-박결교': { permanentId: 'KBO-PL-122598', birthDate: '2001-10-31', heightCm: 177, weightKg: 84, school: '광주동성고', acquisitionInfo: { type: '드래프트', draftYear: 2021, draftRound: 5, draftPick: 49, label: '2021 2차 5R 전체 49번' } },
  'reserve2027-키움-이율서': { permanentId: 'KBO-PL-510152', birthDate: '2005-11-04', heightCm: 185, weightKg: 75, school: '대구고', acquisitionInfo: { type: '드래프트', draftYear: 2025, draftRound: 7, draftPick: 61, label: '2025 7R 전체 61번' } },
  'reserve2027-키움-박결락': { permanentId: 'KBO-PL-795450', birthDate: '2004-11-20', heightCm: 185, weightKg: 86, school: '충암고', acquisitionInfo: { type: '드래프트', draftYear: 2024, draftRound: 8, draftPick: 79, label: '2024 8R 전체 79번' } },
  'reserve2027-키움-권은형': { permanentId: 'KBO-PL-637939', birthDate: '2006-03-02', heightCm: 180, weightKg: 82, school: '용마고', acquisitionInfo: { type: '드래프트', draftYear: 2025, draftRound: 5, draftPick: 41, label: '2025 5R 전체 41번' } },
  'LG-육성-3-오영율': { permanentId: 'KBO-PL-808921', birthDate: '2006-09-11', heightCm: 186, weightKg: 85, school: '창원공고', acquisitionInfo: { type: '드래프트', draftYear: 2025, draftRound: 7, draftPick: 70, label: '2025 7R 전체 70번' } },
  'LG-육성-4-김수오': { permanentId: 'KBO-PL-253402', birthDate: '2000-07-17', heightCm: 178, weightKg: 81, school: '덕수고-홍익대', acquisitionInfo: { type: '드래프트', draftYear: 2023, draftRound: 11, draftPick: 107, label: '2023 11R 전체 107번' } },
  '삼성-육성-1-최민열': { permanentId: 'KBO-PL-439596', birthDate: '2001-05-18', heightCm: 182, weightKg: 82, school: '휘문고', acquisitionInfo: { type: '드래프트', draftYear: 2020, draftRound: 5, draftPick: 45, label: '2020 2차 5R 전체 45번' } },
  '삼성-육성-2-권우겸': { permanentId: 'KBO-PL-378938', birthDate: '1999-10-01', heightCm: 181, weightKg: 84, school: '광주동성고-송원대', acquisitionInfo: { type: '드래프트', draftYear: 2024, draftRound: 5, draftPick: 44, label: '2024 5R 전체 44번' } },
  'KT-육성-4-송훈건': { permanentId: 'KBO-PL-200420', birthDate: '2006-01-06', heightCm: 188, weightKg: 85, school: '강릉고', acquisitionInfo: { type: '드래프트', draftYear: 2025, draftRound: 7, draftPick: 69, label: '2025 7R 전체 69번' } },
  'KIA-육성-2-김민윤': { permanentId: 'KBO-PL-130816', birthDate: '2002-09-08', heightCm: 182, weightKg: 85, school: '배명고-강릉영동대', acquisitionInfo: { type: '드래프트', draftYear: 2024, draftRound: 7, draftPick: 66, label: '2024 7R 전체 66번' } },
  '두산-육성-1-진동식': { permanentId: 'KBO-PL-717357', birthDate: '2005-04-11', heightCm: 181, weightKg: 85, school: '신일고', acquisitionInfo: { type: '드래프트', draftYear: 2024, draftRound: 7, draftPick: 62, label: '2024 7R 전체 62번' } },
  '키움-육성-1-김도운': { permanentId: 'KBO-PL-779388', birthDate: '2006-12-22', heightCm: 187, weightKg: 83, school: '충훈고', acquisitionInfo: { type: '드래프트', draftYear: 2025, draftRound: 1, draftPick: 7, label: '2025 1R 전체 7번' } },
  '키움-육성-4-이한태': { permanentId: 'KBO-PL-147634', birthDate: '2002-07-17', heightCm: 191, weightKg: 88, school: '세광고-동아대', acquisitionInfo: { type: '육성선수', draftYear: 2025, wasDevelopmental: true, label: '2025 육성선수 입단' } },
};

/** 기본 DB 생년월일 오류 정정 (선수 ID → [잘못된 값, KBO 공식 값]) */
export const BIRTH_DATE_CORRECTIONS_BY_ID: Readonly<Record<string, readonly [string, string]>> = {
  'v15-0012': ['2007-12-11', '2007-12-12'], // 전경근 LG
  'v15-0038': ['1994-07-25', '1994-07-31'], // 민혁락 LG
  '2026-SS-67': ['2006-08-18', '2006-08-19'], // 황규철 삼성
  'v15-0214': ['2007-05-28', '2007-05-29'], // 유솔건 삼성
  'v15-0443': ['2000-09-13', '2000-09-15'], // 홍하열 KIA
  '2026-OB-117': ['2003-11-16', '2003-11-17'], // 이서락 두산
  'v26-SS-KHJ': ['2002-08-21', '2002-10-11'], // 이대준 삼성
  'v26-WO-JJY': ['2002-05-16', '2002-05-10'], // 심담완 키움
  'v26-LT-JMR': ['2005-06-13', '2005-08-15'], // 최겸한 롯데
};
