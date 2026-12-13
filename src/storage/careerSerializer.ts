import { CareerSave, GameRecord } from '../types/kbo';

/** 끝난 경기 기록은 바뀌지 않으므로 한 번 만든 JSON 문자열을 재사용 (경기 객체가 사라지면 함께 정리됨) */
const gameJsonCache = new WeakMap<GameRecord, string>();

const SLICE_MS = 12;

/** 화면 갱신·터치 입력이 먼저 처리되도록 실행을 잠시 양보 (백그라운드 탭에서도 지연되지 않음) */
export function yieldToMain(): Promise<void> {
  if (typeof MessageChannel === 'undefined') return new Promise((r) => setTimeout(r, 0));
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      ch.port1.close();
      resolve();
    };
    ch.port2.postMessage(null);
  });
}

/**
 * JSON.stringify(career)와 동일한 내용을 여러 조각으로 나눠 생성합니다.
 * 12ms마다 메인 스레드를 양보하므로 대용량 세이브 저장 중에도 화면이 멈추지 않습니다.
 */
export async function serializeCareerInSlices(career: CareerSave): Promise<string[]> {
  const parts: string[] = ['{'];
  let sliceStart = performance.now();
  let firstKey = true;
  const breathe = async () => {
    if (performance.now() - sliceStart < SLICE_MS) return;
    await yieldToMain();
    sliceStart = performance.now();
  };

  for (const [key, value] of Object.entries(career)) {
    if (value === undefined || typeof value === 'function') continue;
    parts.push(`${firstKey ? '' : ','}${JSON.stringify(key)}:`);
    firstKey = false;

    if (key === 'gamesLedger' && Array.isArray(value)) {
      parts.push('[');
      for (let i = 0; i < value.length; i++) {
        const game = value[i] as GameRecord;
        let json = game && typeof game === 'object' ? gameJsonCache.get(game) : undefined;
        if (json === undefined) {
          // 비어 있는 항목은 JSON.stringify(배열)와 동일하게 null로 기록 (잘못된 JSON 방지)
          json = JSON.stringify(game) ?? 'null';
          if (game && typeof game === 'object') gameJsonCache.set(game, json);
        }
        parts.push(i > 0 ? `,${json}` : json);
        if (i % 8 === 7) await breathe();
      }
      parts.push(']');
    } else if (key === 'players' && value && typeof value === 'object') {
      parts.push('{');
      let first = true;
      let n = 0;
      for (const [pid, player] of Object.entries(value)) {
        if (player === undefined) continue;
        parts.push(`${first ? '' : ','}${JSON.stringify(pid)}:${JSON.stringify(player)}`);
        first = false;
        if (++n % 8 === 0) await breathe();
      }
      parts.push('}');
    } else {
      parts.push(JSON.stringify(value) ?? 'null');
    }
    await breathe();
  }
  parts.push('}');
  return parts;
}
