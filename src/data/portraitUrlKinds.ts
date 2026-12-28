/** 국가별 가상 외국인·아시아쿼터 프로필 경로 여부 (가상 신인 /portraits/virtual/rookies/ 제외) */
export function isVirtualForeignPortraitUrl(url: string | undefined): boolean {
  if (!url) return false;
  return /\/portraits\/virtual\//i.test(url) && !/\/portraits\/virtual\/rookies\//i.test(url);
}
