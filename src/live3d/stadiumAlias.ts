/**
 * 가상 리그 구장명 → 3D 구장 모델·규격 판정용 내부 키 (가상 리그 전환 2026-12-18)
 * - 3D 모델·담장 규격 선택은 기존 구장 식별 문자열로 판정하므로, 가상 구장명을 내부 식별 문자열로 바꿔 넘깁니다.
 * - 화면 표시에는 쓰지 않습니다 (표시는 가상 구장명 그대로).
 */
const FICTIONAL_STADIUM_TO_SHELL_KEY_NAME: [string, string][] = [
  ['한강볼파크', '잠실야구장'],
  ['가디언즈돔', '고척스카이돔'],
  ['호크스파크', '대전한화생명볼파크'],
  ['랩터스파크', '창원NC파크'],
  ['랩터스스타디움', '창원NC파크'],
  ['타이탄즈스타디움', '사직야구장'],
  ['익스플로러스필드', '인천SSG랜더스필드'],
  ['팬서스필드', '광주기아챔피언스필드'],
  ['소서러스필드', '수원KT위즈파크'],
  ['소서러스스타디움', '수원KT위즈파크'],
  ['소서러스파크', '수원KT위즈파크'],
  ['레오스파크', '대구삼성라이온즈파크'],
  ['레오스스타디움', '대구삼성라이온즈파크'],
];

/** 공백 제거한 구장명을 3D 판정용 이름으로 정규화 */
export function stadiumNameForShellMatch(stadiumName: string): string {
  const n = (stadiumName ?? '').replace(/\s/g, '');
  for (const [fictional, key] of FICTIONAL_STADIUM_TO_SHELL_KEY_NAME) if (n.includes(fictional)) return key;
  return n;
}