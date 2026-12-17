import { PlayerAcquisitionInfo } from '../types/kbo';

/**
 * KBO 공식 홈페이지 선수 프로필로 확인한 실존 선수 정보 (2026-12-13 조회)
 * - 이전에는 이름만 확인돼 나이·입단 정보를 추정했던 보류선수 명단 추가 선수·육성선수
 * - 투타는 kboOfficialHandedness.ts 에서 관리
 * - 키움 (실명 삭제)(포수)은 공식 프로필을 확인하지 못해 추정값 유지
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
};

/** 기본 DB 생년월일 오류 정정 (선수 ID → [잘못된 값, KBO 공식 값]) */
export const BIRTH_DATE_CORRECTIONS_BY_ID: Readonly<Record<string, readonly [string, string]>> = {} as Readonly<Record<string, readonly [string, string]>>;
