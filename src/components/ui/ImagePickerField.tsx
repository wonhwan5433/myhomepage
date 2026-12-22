'use client';

import React, { useState } from 'react';
import { Image as ImageIcon, Upload, X } from 'lucide-react';

interface ImagePickerFieldProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  maxWidth?: number;
  aspectClassName?: string;
  allowClear?: boolean;
}

/**
 * 이미지 파일 선택 · 드래그앤드롭 · 자동 압축(WebP/JPEG)을 지원하는 공통 피커
 */
export default function ImagePickerField({
  label,
  value,
  onChange,
  maxWidth = 1200,
  aspectClassName = 'h-20 w-28',
  allowClear = false,
}: ImagePickerFieldProps) {
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);

  const isDataUrl = value.startsWith('data:image/');

  const processImageFile = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;

    setProcessing(true);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setProcessing(false);
        return;
      }

      if (file.type === 'image/svg+xml' && file.size <= 200 * 1024) {
        onChange(result);
        setProcessing(false);
        return;
      }

      const img = new window.Image();
      img.onload = () => {
        try {
          const scale = img.width > 0 ? Math.min(1, maxWidth / img.width) : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            onChange(result);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const webpUrl = canvas.toDataURL('image/webp', 0.84);
          if (webpUrl.startsWith('data:image/webp')) {
            onChange(webpUrl);
          } else {
            onChange(canvas.toDataURL('image/jpeg', 0.82));
          }
        } catch {
          onChange(result);
        } finally {
          setProcessing(false);
        }
      };
      img.onerror = () => {
        onChange(result);
        setProcessing(false);
      };
      img.src = result;
    };
    reader.onerror = () => setProcessing(false);
    reader.readAsDataURL(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    processImageFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    processImageFile(file);
  };

  const statusText = processing
    ? '이미지 최적화 적용 중...'
    : isDataUrl
    ? '✅ 내 사진 적용됨'
    : value
    ? '기본 샘플 사진 적용됨'
    : '이미지 없음';

  return (
    <div className="space-y-2">
      <label className="block text-xs font-bold text-slate-600">{label}</label>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!dragging) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`rounded-2xl border p-3 transition ${
          dragging
            ? 'border-dashed border-indigo-500 bg-indigo-50/70'
            : 'border-slate-200 bg-white'
        }`}
      >
        <div className="flex items-center gap-3">
          {/* 좌측 썸네일 미리보기 */}
          <div
            className={`${aspectClassName} flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100`}
          >
            {value ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={value} alt={label} className="h-full w-full object-cover" />
            ) : (
              <ImageIcon className="h-5 w-5 text-slate-400" />
            )}
          </div>

          {/* 우측 안내 + 가져오기 버튼 */}
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <span
                className={`inline-block rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                  isDataUrl
                    ? 'bg-emerald-50 text-emerald-700'
                    : value
                    ? 'bg-slate-100 text-slate-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                {statusText}
              </span>
              <p className="mt-1 text-[11px] leading-snug text-slate-400">
                컴퓨터·휴대폰 사진을 가져오거나 파일을 끌어다 놓으세요
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800">
                <Upload className="h-3.5 w-3.5 text-amber-300" />
                <span>📁 이미지 가져오기</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileInputChange}
                  className="hidden"
                />
              </label>

              {allowClear && value && (
                <button
                  type="button"
                  onClick={() => onChange('')}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-100"
                >
                  <X className="h-3 w-3" />
                  <span>삭제</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
