'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { XCircle } from 'lucide-react';

function PaymentFailContent() {
  const searchParams = useSearchParams();
  const message = searchParams.get('message') || '결제가 취소되었거나 실패했습니다.';

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl">
        <XCircle className="mx-auto h-14 w-14 text-rose-500" />
        <h1 className="mt-4 text-2xl font-extrabold text-slate-900">결제가 중단되었습니다</h1>
        <p className="mt-2 text-sm text-slate-600">{message}</p>
        <Link
          href="/"
          className="mt-6 inline-block w-full rounded-xl bg-slate-900 py-3.5 text-sm font-bold text-white hover:bg-slate-800"
        >
          쇼핑몰로 돌아가기
        </Link>
      </div>
    </div>
  );
}

export default function PaymentFailPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm">로딩 중...</div>}>
      <PaymentFailContent />
    </Suspense>
  );
}

