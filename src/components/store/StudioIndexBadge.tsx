'use client';

import React from 'react';

export type StudioSectionFilter = 'hero' | 'shop' | 'usp' | 'about' | 'community' | 'footer';

interface StudioIndexBadgeProps {
  show: boolean;
  code: string;
  label: string;
  sectionFilter: StudioSectionFilter;
  editorAnchorId: string;
  className?: string;
}

/**
 * 스튜디오 편집 화면(drawerOpen === true)에서만 왼쪽 쇼핑몰 미리보기 위에 표시되는 위치 번호표 배지.
 * 독립 자사몰에서는 show=false 로 동작하여 고객에게는 전혀 노출되지 않습니다.
 */
export default function StudioIndexBadge({
  show,
  code,
  label,
  sectionFilter,
  editorAnchorId,
  className = '',
}: StudioIndexBadgeProps) {
  if (!show) return null;

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent<{ sectionFilter: StudioSectionFilter; editorAnchorId: string }>(
        'gadoory:jump-to-editor',
        {
          detail: { sectionFilter, editorAnchorId },
        }
      )
    );
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      title="클릭하면 오른쪽 셋업창의 해당 수정칸으로 바로 이동합니다"
      className={`inline-flex w-fit shrink-0 items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10.5px] font-extrabold tracking-normal text-slate-950 normal-case shadow-md ring-2 ring-slate-900 transition hover:scale-105 hover:bg-amber-300 ${className}`}
    >
      <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9.5px] font-black leading-none text-amber-300">
        {code}
      </span>
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );
}
