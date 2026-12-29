/**
 * 방송 카메라 ② Camera State Machine — 지금 어느 카메라인지, 언제 바꾸고 언제 돌아올지 관리 (순수 로직)
 *
 * 받아들이는 규칙
 *  - 강제 요청(투구 시작·타격)은 항상 즉시
 *  - 우선순위가 높으면 최소 유지 시간 전이라도 전환, 단 컷 사이에는 쿨다운
 *  - 우선순위가 낮거나 같으면 최소 유지 시간이 지난 뒤 전환 (그동안 잠깐 대기, 늦으면 버림)
 *  - 같은 카메라·같은 대상 요청은 무시, `until` 이 지나면 기본 중계 카메라로 복귀
 */
import type { CameraState, ShotRequest } from './director';

/** 컷과 컷 사이 최소 간격 (실제 초) */
export const CUT_COOLDOWN = 0.6;
/** 대기 중인 요청이 유효한 시간 (재생 초) */
const PENDING_TTL = 1.1;

const BASE: ShotRequest = { t: 0, shot: 'broadcast', state: 'BASE', priority: 0, min: 0, cut: true };

export class CameraStateMachine {
  current: ShotRequest = BASE;
  /** 현재 카메라가 켜진 시각 (실제 초) */
  since = -99;
  /** 전환할 때마다 1씩 증가 */
  serial = 0;
  private list: ShotRequest[] = [];
  private next = 0;
  private pending: ShotRequest | null = null;

  get state(): CameraState {
    return this.current.state;
  }

  /** 새 장면의 요청 목록 (이전 장면의 카메라는 새 요청이 올 때까지 유지) */
  load(list: ShotRequest[]): void {
    this.list = list;
    this.next = 0;
    this.pending = null;
    // 앞 장면의 복귀 시각은 새 장면에서 의미가 없음
    if (this.current.until !== undefined) this.current = { ...this.current, until: 0 };
  }

  private accepts(r: ShotRequest, now: number): boolean {
    const held = now - this.since;
    if (r.force) return true;
    if (r.cut && held < CUT_COOLDOWN) return false;
    return r.priority > this.current.priority || held >= this.current.min;
  }

  private go(r: ShotRequest, now: number): void {
    this.current = r;
    this.since = now;
    this.serial += 1;
    this.pending = null;
  }

  private same(r: ShotRequest): boolean {
    const c = this.current;
    return c.shot === r.shot && c.follow === r.follow && c.base === r.base;
  }

  /** 재생 시각 t, 실제 시각 now(초). 반환: 이번에 카메라가 바뀌었는지 */
  update(t: number, now: number): boolean {
    const before = this.serial;
    // 고배속에서 한 프레임에 여러 이벤트가 지나가면 가장 중요한 것만
    let due: ShotRequest | null = this.pending;
    while (this.next < this.list.length && this.list[this.next].t <= t) {
      const r = this.list[this.next++];
      if (!due || r.force || r.priority >= due.priority || due.t < r.t - 0.3) due = r;
    }
    if (due) {
      if (this.same(due)) {
        // 같은 화면이면 그대로 두고 규칙만 새 요청으로 갱신
        this.current = { ...due, priority: Math.max(due.priority, due.state === 'BASE' ? 0 : this.current.priority) };
        this.pending = null;
      } else if (this.accepts(due, now)) this.go(due, now);
      else this.pending = due.state !== 'BASE' && t - due.t > PENDING_TTL ? null : due;
    }
    const u = this.current.until;
    if (u !== undefined && t >= u && !this.pending && now - this.since >= Math.min(this.current.min, CUT_COOLDOWN)) this.go(BASE, now);
    return this.serial !== before;
  }
}
