'use client';

import React, { useEffect, useState } from 'react';
import { X, ChevronLeft, ChevronRight, Sparkles, ArrowRight } from 'lucide-react';
import { PopupItem, PopupTheme } from '@/types/store';

interface StorePopupModalProps {
  primaryColor: string;
}

const THEME_CLASSES: Record<
  PopupTheme,
  { card: string; badge: string; subtext: string; footer: string }
> = {
  light: {
    card: 'bg-white text-slate-900 border border-slate-200',
    badge: 'bg-emerald-50 text-emerald-700',
    subtext: 'text-slate-600',
    footer: 'bg-slate-50 border-t border-slate-200 text-slate-500',
  },
  emerald: {
    card: 'bg-gradient-to-br from-teal-800 to-emerald-900 text-white border border-emerald-700',
    badge: 'bg-white/15 text-emerald-100',
    subtext: 'text-emerald-50/90',
    footer: 'bg-black/20 border-t border-white/10 text-emerald-100/80',
  },
  warm: {
    card: 'bg-[#FAF6EE] text-stone-900 border border-stone-300',
    badge: 'bg-amber-100 text-amber-900',
    subtext: 'text-stone-600',
    footer: 'bg-[#EFECE4] border-t border-stone-300 text-stone-600',
  },
  navy: {
    card: 'bg-gradient-to-br from-slate-900 to-indigo-950 text-white border border-indigo-800',
    badge: 'bg-indigo-500/25 text-indigo-200',
    subtext: 'text-slate-200',
    footer: 'bg-black/25 border-t border-white/10 text-slate-300',
  },
};

export default function StorePopupModal({ primaryColor }: StorePopupModalProps) {
  const [popups, setPopups] = useState<PopupItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const forcePreview = params.get('previewPopup') === '1';

    fetch('/api/popups?active=1')
      .then((r) => r.json())
      .then((data) => {
        const activeList = (data.popups || []) as PopupItem[];
        const todayStr = new Date().toISOString().slice(0, 10);

        const filtered = forcePreview
          ? activeList
          : activeList.filter((p) => {
              const hiddenDate = localStorage.getItem(`gadoory_hide_popup_${p.id}`);
              return hiddenDate !== todayStr;
            });

        if (filtered.length > 0) {
          setPopups(filtered);
          setCurrentIndex(0);
          setVisible(true);
        }
      })
      .catch(() => {});
  }, []);

  if (!visible || popups.length === 0) return null;

  const current = popups[currentIndex] || popups[0];
  const themeStyle = THEME_CLASSES[current.theme || 'light'] || THEME_CLASSES.light;

  const handleHideToday = () => {
    const todayStr = new Date().toISOString().slice(0, 10);
    localStorage.setItem(`gadoory_hide_popup_${current.id}`, todayStr);
    const remaining = popups.filter((p) => p.id !== current.id);
    if (remaining.length === 0) {
      setVisible(false);
    } else {
      setPopups(remaining);
      setCurrentIndex(0);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
      <div
        className={`relative w-full max-w-md overflow-hidden rounded-3xl shadow-2xl transition-all ${themeStyle.card}`}
      >
        <button
          type="button"
          onClick={() => setVisible(false)}
          className="absolute right-3.5 top-3.5 z-10 rounded-full bg-black/20 p-2 text-white backdrop-blur-sm hover:bg-black/40"
          aria-label="팝업 닫기"
        >
          <X className="h-4 w-4" />
        </button>

        {current.image_url && (
          <div className="aspect-[16/9] w-full overflow-hidden bg-slate-100">
            <img
              src={current.image_url}
              alt={current.title}
              className="h-full w-full object-cover"
            />
          </div>
        )}

        <div className="p-6 sm:p-7">
          <div className="flex items-center justify-between">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold ${themeStyle.badge}`}
            >
              <Sparkles className="h-3 w-3" />
              {current.badge}
            </span>

            {popups.length > 1 && (
              <div className="flex items-center gap-1 text-xs font-bold opacity-80">
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((i) => (i - 1 + popups.length) % popups.length)
                  }
                  className="rounded p-1 hover:bg-black/10"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span>
                  {currentIndex + 1} / {popups.length}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => (i + 1) % popups.length)}
                  className="rounded p-1 hover:bg-black/10"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <h3 className="mt-3.5 text-xl font-black leading-snug">{current.title}</h3>
          <p className={`mt-2.5 whitespace-pre-line text-sm leading-relaxed ${themeStyle.subtext}`}>
            {current.content}
          </p>

          {current.button_text && (
            <a
              href={current.link_url || '#products'}
              onClick={() => setVisible(false)}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:opacity-95"
              style={{
                backgroundColor:
                  current.theme === 'emerald' || current.theme === 'navy'
                    ? '#f59e0b'
                    : primaryColor,
              }}
            >
              <span>{current.button_text}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          )}
        </div>

        <div className={`flex items-center justify-between px-6 py-3.5 text-xs font-semibold ${themeStyle.footer}`}>
          <button type="button" onClick={handleHideToday} className="hover:underline">
            오늘 하루 보지 않기
          </button>
          <button
            type="button"
            onClick={() => setVisible(false)}
            className="font-extrabold hover:underline"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}

