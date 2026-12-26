/**
 * 팝업 닫힘 효과 (표시 전용)
 * - `ui-popup` 클래스를 가진 창이 화면에서 사라지면, 조작할 수 없는 복제본을 잠깐 남겨 부드럽게 사라지게 한다.
 * - 화면 효과를 끄면 아무 일도 하지 않는다.
 */
import { isUiMotionReduced } from './uiMotion';

const LEAVE_MS = 150;
let installed = false;

export function installPopupExitEffect(): void {
  if (installed || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  installed = true;
  const observer = new MutationObserver((records) => {
    for (const rec of records) {
      if (rec.removedNodes.length === 0) continue;
      for (const node of Array.from(rec.removedNodes)) {
        if (!(node instanceof HTMLElement) || !node.classList.contains('ui-popup')) continue;
        if (node.isConnected || node.classList.contains('ui-popup-leaving') || isUiMotionReduced()) continue;
        const parent = rec.target as HTMLElement;
        if (!parent.isConnected) continue;
        const ghost = node.cloneNode(true) as HTMLElement;
        ghost.setAttribute('aria-hidden', 'true');
        ghost.setAttribute('inert', '');
        [ghost, ...Array.from(ghost.querySelectorAll<HTMLElement>('[id],[data-testid]'))].forEach((el) => {
          el.removeAttribute('id');
          el.removeAttribute('data-testid');
        });
        parent.appendChild(ghost);
        // 시작 상태를 한 번 그린 뒤 사라지는 상태로 바꾼다
        ghost.style.animation = 'none';
        void ghost.offsetWidth;
        ghost.classList.add('ui-popup-leaving');
        window.setTimeout(() => ghost.remove(), LEAVE_MS);
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
