'use client';

import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { OrderRecord, OrderStatus } from '@/types/store';
import { useAdminData } from '@/components/admin/AdminDataProvider';

export default function AdminOrdersPage() {
  const { dashboard, dashboardLoading, refreshDashboard } = useAdminData();
  const [orders, setOrders] = useState<OrderRecord[]>(() => dashboard?.orders || []);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');

  useEffect(() => {
    if (dashboard?.orders) {
      setOrders(dashboard.orders);
    }
  }, [dashboard?.orders]);

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
    );
    await fetch('/api/orders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, status: nextStatus }),
    });
    refreshDashboard();
  };

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        o.customer_name.toLowerCase().includes(q) ||
        o.customer_phone.includes(q) ||
        o.order_number.toLowerCase().includes(q) ||
        o.product_name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  if (dashboardLoading && !dashboard) {
    return <div className="p-8 text-sm font-semibold text-slate-500">주문 내역을 불러오는 중...</div>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600">
          ORDER MANAGEMENT
        </span>
        <h1 className="mt-0.5 text-2xl font-black text-slate-900">주문 · 결제 관리</h1>
        <p className="mt-1 text-xs text-slate-500">
          자사몰에서 발생한 모든 주문과 배송 진행 상태를 한눈에 관리합니다.
        </p>
      </div>

      <div className="flex flex-col justify-between gap-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1.5">
          {[
            { k: 'ALL', label: '전체 주문' },
            { k: 'PAID', label: '결제완료' },
            { k: 'SHIPPING', label: '배송/준비중' },
            { k: 'COMPLETED', label: '거래완료' },
            { k: 'CANCELLED', label: '취소' },
          ].map((tab) => (
            <button
              key={tab.k}
              type="button"
              onClick={() => setStatusFilter(tab.k as 'ALL' | OrderStatus)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                statusFilter === tab.k
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="주문자명, 연락처, 주문번호 검색"
            className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-xs focus:border-slate-900 focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-3.5 font-bold">주문번호 / 일시</th>
                <th className="px-5 py-3.5 font-bold">주문자 / 연락처</th>
                <th className="px-5 py-3.5 font-bold">상품 및 배송메모</th>
                <th className="px-5 py-3.5 font-bold text-right">결제금액</th>
                <th className="px-5 py-3.5 font-bold text-center">진행상태 변경</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    표시할 주문 내역이 없습니다.
                  </td>
                </tr>
              ) : (
                filtered.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <p className="font-mono font-bold text-slate-900">{ord.order_number}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {new Date(ord.created_at).toLocaleString('ko-KR')}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-bold text-slate-900">{ord.customer_name}</p>
                      <p className="font-mono text-[11px] text-slate-500">{ord.customer_phone}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-bold text-slate-800">
                        {ord.product_name} × {ord.quantity}개
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{ord.shipping_address}</p>
                      <span className="mt-1 inline-block rounded bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">
                        {ord.payment_method}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right text-sm font-black text-slate-900">
                      {Number(ord.amount).toLocaleString()}원
                    </td>
                    <td className="px-5 py-4 text-center">
                      <select
                        value={ord.status}
                        onChange={(e) =>
                          handleStatusChange(ord.id, e.target.value as OrderStatus)
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 focus:border-slate-900 focus:outline-none"
                      >
                        <option value="PAID">결제완료</option>
                        <option value="SHIPPING">배송/준비중</option>
                        <option value="COMPLETED">거래완료</option>
                        <option value="CANCELLED">주문취소</option>
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

