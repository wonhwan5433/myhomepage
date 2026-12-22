'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Plus,
  Trash2,
  Edit3,
  Eye,
  EyeOff,
  ExternalLink,
  X,
  Megaphone,
} from 'lucide-react';
import { PopupItem, PopupTheme } from '@/types/store';
import ImagePickerField from '@/components/ui/ImagePickerField';

const THEME_OPTIONS: { value: PopupTheme; label: string }[] = [
  { value: 'light', label: '화이트 깔끔형 (기본)' },
  { value: 'emerald', label: '에메랄드 포인트형' },
  { value: 'warm', label: '웜 베이지 감성형' },
  { value: 'navy', label: '네이비 프리미엄형' },
];

export default function AdminPopupsPage() {
  const [popups, setPopups] = useState<PopupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PopupItem | null>(null);

  // 폼 상태
  const [badge, setBadge] = useState('깜짝 혜택');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [buttonText, setButtonText] = useState('혜택 상품 보러가기');
  const [linkUrl, setLinkUrl] = useState('#products');
  const [theme, setTheme] = useState<PopupTheme>('light');
  const [isActive, setIsActive] = useState(true);

  const loadPopups = async () => {
    const res = await fetch('/api/popups');
    const data = await res.json();
    setPopups(data.popups || []);
    setLoading(false);
  };

  useEffect(() => {
    loadPopups();
  }, []);

  const openCreateModal = () => {
    setEditing(null);
    setBadge('자사몰 단독 이벤트');
    setTitle('');
    setContent('');
    setImageUrl('');
    setButtonText('자세히 보기');
    setLinkUrl('#products');
    setTheme('light');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEditModal = (p: PopupItem) => {
    setEditing(p);
    setBadge(p.badge);
    setTitle(p.title);
    setContent(p.content);
    setImageUrl(p.image_url);
    setButtonText(p.button_text);
    setLinkUrl(p.link_url);
    setTheme(p.theme);
    setIsActive(p.is_active);
    setModalOpen(true);
  };

  const handleSavePopup = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      badge,
      title,
      content,
      image_url: imageUrl,
      button_text: buttonText,
      link_url: linkUrl,
      theme,
      is_active: isActive,
    };

    if (editing) {
      await fetch('/api/popups', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: editing.id, ...payload }),
      });
    } else {
      await fetch('/api/popups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    }
    setModalOpen(false);
    await loadPopups();
  };

  const handleToggleActive = async (p: PopupItem) => {
    await fetch('/api/popups', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: p.id, is_active: !p.is_active }),
    });
    await loadPopups();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/popups?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadPopups();
  };

  if (loading) {
    return <div className="p-8 text-sm font-semibold text-slate-500">팝업 목록을 불러오는 중...</div>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* 상단 헤더 */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600">
            STOREFRONT POPUP SYNC
          </span>
          <h1 className="mt-0.5 text-2xl font-black text-slate-900">이벤트 · 공지 팝업 관리</h1>
          <p className="mt-1 text-xs text-slate-500">
            여기서 켜둔(`노출중`) 팝업은 내 쇼핑몰 메인 화면 접속 시 고객에게 즉시 노출됩니다.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/?previewPopup=1"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            <span>쇼핑몰에서 팝업 바로 확인</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4 text-emerald-400" /> 새 팝업 만들기
          </button>
        </div>
      </div>

      {/* 팝업 카드 그리드 */}
      {popups.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center">
          <Megaphone className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-bold text-slate-700">등록된 팝업이 없습니다</p>
          <p className="mt-1 text-xs text-slate-400">
            신메뉴 출시, 휴무 안내, 게릴라 할인 이벤트를 팝업으로 띄워보세요!
          </p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {popups.map((p) => (
            <div
              key={p.id}
              className={`flex flex-col justify-between overflow-hidden rounded-3xl border bg-white shadow-sm transition ${
                p.is_active ? 'border-emerald-400 ring-2 ring-emerald-500/15' : 'border-slate-200 opacity-75'
              }`}
            >
              <div>
                {p.image_url && (
                  <div className="aspect-[16/7] overflow-hidden bg-slate-100">
                    <img src={p.image_url} alt={p.title} className="h-full w-full object-cover" />
                  </div>
                )}

                <div className="p-6">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-extrabold text-slate-700">
                      {p.badge}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(p)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold transition ${
                        p.is_active
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                      }`}
                    >
                      {p.is_active ? (
                        <>
                          <Eye className="h-3.5 w-3.5" /> 쇼핑몰 노출중 (ON)
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5" /> 숨김 상태 (OFF)
                        </>
                      )}
                    </button>
                  </div>

                  <h3 className="mt-3 text-lg font-extrabold text-slate-900">{p.title}</h3>
                  <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-600">
                    {p.content}
                  </p>
                  <p className="mt-3 text-[11px] font-semibold text-slate-400">
                    버튼: [{p.button_text}] → 이동경로: <code>{p.link_url}</code>
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-3.5">
                <button
                  type="button"
                  onClick={() => openEditModal(p)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <Edit3 className="h-3.5 w-3.5" /> 수정
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" /> 삭제
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 생성·수정 모달 */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSavePopup}
            className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-7 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="absolute right-4 top-4 rounded-full p-2 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="text-xl font-black text-slate-900">
              {editing ? '팝업 수정하기' : '새 이벤트·공지 팝업 만들기'}
            </h3>

            <div className="mt-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">상단 배지</label>
                  <input
                    type="text"
                    value={badge}
                    onChange={(e) => setBadge(e.target.value)}
                    placeholder="깜짝 할인 / 배송 공지"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">팝업 색상 테마</label>
                  <select
                    value={theme}
                    onChange={(e) => setTheme(e.target.value as PopupTheme)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                  >
                    {THEME_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">팝업 제목 *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="예: 비 오는 날 전 메뉴 3,000원 즉시 할인!"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">상세 내용</label>
                <textarea
                  rows={3}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="팝업 본문 안내 문구를 적어주세요."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <ImagePickerField
                label="팝업 상단 이미지 (선택사항 · 비워두면 깔끔한 텍스트형)"
                value={imageUrl}
                onChange={setImageUrl}
                maxWidth={900}
                aspectClassName="h-16 w-28"
                allowClear
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">버튼 문구</label>
                  <input
                    type="text"
                    value={buttonText}
                    onChange={(e) => setButtonText(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">클릭 시 이동 위치</label>
                  <input
                    type="text"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="#products 또는 #board"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-extrabold text-emerald-900">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                저장 즉시 내 쇼핑몰 메인 화면에 팝업 띄우기 (노출 ON)
              </label>
            </div>

            <button
              type="submit"
              className="mt-6 w-full rounded-2xl bg-slate-900 py-3.5 text-sm font-extrabold text-white hover:bg-slate-800"
            >
              팝업 저장하기
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

