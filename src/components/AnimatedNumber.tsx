import React, { useEffect, useRef, useState } from 'react';
import { isUiMotionReduced } from '../utils/uiMotion';

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  durationMs?: number;
  prefix?: string;
  suffix?: string;
  useLocale?: boolean;
  /** Render leading zero or omit for batting avg / win pct like .583 */
  omitLeadingZero?: boolean;
  /** 처음 나타날 때 0부터 세어 올리기 */
  countOnMount?: boolean;
  className?: string;
}

/**
 * 전광판 스타일 숫자 카운트업(롤링) 컴포넌트
 * - 값이 바뀔 때 이전 값에서 새 값으로 부드럽게 보간
 * - countOnMount 이면 처음 나타날 때도 0부터 세어 올림
 * - 화면 효과 끄기·기기 '동작 줄이기'에서는 즉시 표시
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  decimals = 0,
  durationMs = 420,
  prefix = '',
  suffix = '',
  useLocale = false,
  omitLeadingZero = false,
  countOnMount = false,
  className,
}) => {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [initial] = useState<number>(() => (countOnMount && !isUiMotionReduced() ? 0 : safeTarget));
  const [display, setDisplay] = useState<number>(initial);
  const prevRef = useRef<number>(initial);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = safeTarget;
    if (Math.abs(endVal - startVal) < 0.0001) {
      setDisplay(endVal);
      prevRef.current = endVal;
      return;
    }

    if (isUiMotionReduced() || durationMs <= 0) {
      setDisplay(endVal);
      prevRef.current = endVal;
      return;
    }

    let rafId = 0;
    let shown = startVal;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (endVal - startVal) * eased;
      shown = current;
      setDisplay(current);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplay(endVal);
        prevRef.current = endVal;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      // 도중에 값이 바뀌면 화면에 보이던 숫자에서 이어서 센다
      prevRef.current = shown;
    };
  }, [safeTarget, durationMs]);

  let formatted: string;
  if (decimals > 0) {
    formatted = display.toFixed(decimals);
    if (omitLeadingZero && formatted.startsWith('0.')) {
      formatted = formatted.slice(1);
    }
  } else {
    const rounded = Math.round(display);
    formatted = useLocale ? rounded.toLocaleString() : String(rounded);
  }

  return (
    <span className={className}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};
