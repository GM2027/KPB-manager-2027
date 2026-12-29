import React from 'react';

/** 중계 LIVE 표시: 검은 판 위 빨간 점과 기울어진 굵은 흰 글씨 (글꼴이 달라도 같은 모양이 되도록 도형으로 그림) */
export const LiveBadge: React.FC<{ ended?: boolean; className?: string }> = ({ ended, className = 'h-[22px]' }) => (
  <svg viewBox="0 0 486 141" className={`${className} w-auto shrink-0 block`} role="img" aria-label={ended ? '경기 종료' : '생중계'}>
    <rect width="486" height="141" fill="#1a1a1a" />
    <circle cx="77" cy="71" r="30" fill={ended ? '#8b8f98' : '#ff0000'} className={ended ? undefined : 'animate-pulse'} />
    <g fill="#ffffff" stroke="#ffffff" strokeWidth="7" strokeLinejoin="round">
      {ended ? (
        // END
        <path d="M170 31h64l-5 17h-39l-4 14h34l-5 16h-34l-5 15h40l-5 18h-65zM259 31h23l22 46 14-46h21l-24 80h-22l-23-47-14 47h-21zM364 31h32c30 0 42 14 35 40-8 27-26 40-57 40h-34zM380 49l-14 44h14c15 0 24-7 28-22 5-15 0-22-15-22z" fillRule="evenodd" />
      ) : (
        <>
          <path d="M171 31h18l-20 65h39l-4 15h-60z" />
          <path d="M249 31h19l-25 80h-20z" />
          <path d="M285 31h19l1 50 39-50h21l-59 80h-19z" />
          <path d="M383 31h63l-4 13h-43l-7 21h41l-4 13h-41l-6 19h43l-4 14h-63z" />
        </>
      )}
    </g>
  </svg>
);
