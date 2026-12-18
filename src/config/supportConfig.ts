/**
 * KPB GM 2027 — 개발자 후원(Fairy) 연동 설정
 *
 * - 향후 Fairy 후원 서비스가 정식 오픈되면 `enabled`를 `true`로 변경하고
 *   `supportUrl`에 공식 Fairy 후원 페이지 주소(https://...)를 입력하면 즉시 활성화됩니다.
 * - 빌드 환경 변수(`VITE_FAIRY_SUPPORT_ENABLED`, `VITE_FAIRY_SUPPORT_URL`)로도 제어할 수 있습니다.
 * - 게임 앱 내부에서는 어떠한 결제 정보나 개인정보도 수집·저장하지 않습니다.
 */

export interface FairySupportConfig {
  /** 후원 서비스 제공자 이름 */
  readonly providerName: string;
  /** 후원 기능 활성화 여부 (false일 경우 준비 중 상태 표시 및 외부 연결 비활성화) */
  readonly enabled: boolean;
  /** 외부 Fairy 후원 페이지 URL (반드시 https:// 로 시작하는 유효한 주소만 허용) */
  readonly supportUrl: string;
  /** 준비 중 상태일 때 안내 문구 */
  readonly comingSoonNotice: string;
  /** 후원 안내 설명 문구 */
  readonly description: string;
}

export interface FairySupportRuntimeState {
  readonly providerName: string;
  /** 설정상 활성화 플래그 */
  readonly enabled: boolean;
  /** 검증을 통과한 안전한 외부 HTTPS URL (미설정·비유효 시 null) */
  readonly safeSupportUrl: string | null;
  /** 실제로 외부 후원 페이지를 열 수 있는 상태인지 여부 */
  readonly canOpenExternal: boolean;
  readonly comingSoonNotice: string;
  readonly description: string;
}

function readEnvString(key: string): string {
  try {
    const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
    return typeof env?.[key] === 'string' ? env[key]!.trim() : '';
  } catch {
    return '';
  }
}

/**
 * 기본 Fairy 후원 설정값.
 * 공식 Fairy 후원 페이지가 연동되어 있으며, `enabled` 플래그로 언제든 켜거나 끌 수 있습니다.
 */
const DEFAULT_FAIRY_SUPPORT_CONFIG: FairySupportConfig = {
  providerName: 'Fairy',
  enabled: true,
  supportUrl: 'https://fairy.hada.io/@kpbgm2027',
  comingSoonNotice: 'Fairy 후원 페이지를 준비 중입니다. 정식 오픈 후 이 메뉴에서 바로 이동하실 수 있습니다.',
  description:
    'KPB GM 2027은 무료로 즐길 수 있는 가상 프로야구 단장 시뮬레이터입니다. Fairy 후원을 통해 지속적인 업데이트와 신규 기능 개발을 응원하실 수 있습니다.',
};

const envEnabledRaw = readEnvString('VITE_FAIRY_SUPPORT_ENABLED').toLowerCase();
const envUrlRaw = readEnvString('VITE_FAIRY_SUPPORT_URL');

export const FAIRY_SUPPORT_CONFIG: FairySupportConfig = Object.freeze({
  ...DEFAULT_FAIRY_SUPPORT_CONFIG,
  enabled: envEnabledRaw ? envEnabledRaw === 'true' : DEFAULT_FAIRY_SUPPORT_CONFIG.enabled,
  supportUrl: envUrlRaw || DEFAULT_FAIRY_SUPPORT_CONFIG.supportUrl,
});

/**
 * 외부 후원 페이지 URL 안전성 검증.
 * https:// 프로토콜을 가진 유효한 절대 URL만 허용합니다.
 */
export function resolveSafeSupportUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * 설정값으로부터 현재 UI가 표시해야 할 후원 활성화 상태를 계산합니다.
 * `enabled === true` 이고 안전한 `https://` URL이 설정된 경우에만 외부 연결을 허용합니다.
 */
export function getFairySupportState(
  config: FairySupportConfig = FAIRY_SUPPORT_CONFIG,
): FairySupportRuntimeState {
  const safeSupportUrl = resolveSafeSupportUrl(config.supportUrl);
  const canOpenExternal = Boolean(config.enabled && safeSupportUrl);

  return {
    providerName: config.providerName,
    enabled: config.enabled,
    safeSupportUrl: canOpenExternal ? safeSupportUrl : null,
    canOpenExternal,
    comingSoonNotice: config.comingSoonNotice,
    description: config.description,
  };
}
