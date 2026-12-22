'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  X,
  KeyRound,
  Gift,
  ShoppingBag,
  Coins,
  Coffee,
  TicketPercent,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  RotateCcw,
  LogOut,
  Check,
  Copy,
  ExternalLink,
  Calendar,
  UserCheck,
} from 'lucide-react';
import { CustomerProfile, OrderRecord } from '@/types/store';
import WheelDatePicker from '@/components/WheelDatePicker';
import { formatPhoneNumber, validatePhoneNumber } from '@/lib/validation';
import { getPasswordRuleChecks, validatePassword } from '@/lib/password-policy';
import {
  PasswordRulesIndicator,
  PasswordMatchIndicator,
} from '@/components/PasswordRequirementsChecklist';

interface CouponDetailItem {
  code: string;
  label: string;
  discount: number;
}

interface CustomerMyPageModalProps {
  isOpen: boolean;
  onClose: () => void;
  brandName: string;
  primaryColor: string;
  initialView?: 'login' | 'forgot' | 'benefits' | 'password';
  onCustomerChange?: (customer: CustomerProfile | null) => void;
  onSwitchToRegister?: () => void;
}

export default function CustomerMyPageModal({
  isOpen,
  onClose,
  brandName,
  primaryColor,
  initialView = 'login',
  onCustomerChange,
  onSwitchToRegister,
}: CustomerMyPageModalProps) {
  const [loadingSession, setLoadingSession] = useState(false);
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [couponDetails, setCouponDetails] = useState<CouponDetailItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);

  // 비로그인 뷰 ('login' | 'forgot')
  const [guestView, setGuestView] = useState<'login' | 'forgot'>('login');
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // 비밀번호 찾기
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSubmittedEmail, setForgotSubmittedEmail] = useState<string | null>(null);
  const [forgotMessage, setForgotMessage] = useState('');
  const [previewResetUrl, setPreviewResetUrl] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);

  // 로그인 후 탭 ('password' = 정보수정/비번변경 | 'benefits' = 혜택/주문)
  const [memberTab, setMemberTab] = useState<'password' | 'benefits'>('benefits');
  const [copiedCode, setCopiedCode] = useState('');

  // 정보수정 + 비밀번호 단독 변경 (midcamstone ProfileForm 동일 구조)
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editBirthDate, setEditBirthDate] = useState('1985-01-01');
  const [editGender, setEditGender] = useState<'male' | 'female' | ''>('');
  const [editConsent, setEditConsent] = useState(true);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdStatus, setPwdStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const [profileBusy, setProfileBusy] = useState(false);
  const [profileStatus, setProfileStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const { allRulesMet } = getPasswordRuleChecks(newPassword);
  const isMatching = newPassword.length > 0 && newPassword === confirmPassword;

  const loadSession = useCallback(async () => {
    setLoadingSession(true);
    try {
      const res = await fetch('/api/customer-auth', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data?.authenticated && data?.customer) {
        const cust = data.customer as CustomerProfile;
        setCustomer(cust);
        setCouponDetails(Array.isArray(data.couponDetails) ? data.couponDetails : []);
        setOrders(Array.isArray(data.orders) ? data.orders : []);
        setEditName(cust.name || '');
        setEditPhone(cust.phone || '');
        setEditEmail(cust.email || '');
        setEditBirthDate(cust.birth_date || '1985-01-01');
        setEditGender(cust.gender === 'male' || cust.gender === 'female' ? cust.gender : '');
        setEditConsent(cust.marketing_consent !== false);
        onCustomerChange?.(cust);
      } else {
        setCustomer(null);
        setCouponDetails([]);
        setOrders([]);
        onCustomerChange?.(null);
      }
    } catch {
      // ignore fetch error
    } finally {
      setLoadingSession(false);
    }
  }, [onCustomerChange]);

  useEffect(() => {
    if (!isOpen) return;
    setAuthError('');
    setForgotError('');
    setForgotSubmittedEmail(null);
    setPreviewResetUrl(null);
    setPwdStatus(null);
    setProfileStatus(null);
    setGuestView(initialView === 'forgot' ? 'forgot' : 'login');
    setMemberTab(initialView === 'password' ? 'password' : 'benefits');
    void loadSession();
  }, [isOpen, initialView, loadSession]);

  if (!isOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !loginPassword) {
      setAuthError('이메일(또는 휴대폰 번호)과 비밀번호를 입력해주세요.');
      return;
    }
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await fetch('/api/customer-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'login',
          identifier: identifier.trim(),
          password: loginPassword,
          rememberMe,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || '로그인에 실패했습니다.');
      } else {
        setLoginPassword('');
        await loadSession();
      }
    } catch {
      setAuthError('로그인 요청 중 오류가 발생했습니다.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) {
      setForgotError('가입하신 이메일 주소를 입력해주세요.');
      return;
    }
    setForgotBusy(true);
    setForgotError('');
    try {
      const res = await fetch('/api/customer-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'forgot-password',
          email: forgotEmail.trim().toLowerCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setForgotError(data.error || '요청 처리 중 오류가 발생했습니다.');
      } else {
        setForgotSubmittedEmail(forgotEmail.trim().toLowerCase());
        setForgotMessage(data.message || '비밀번호 재설정 안내 메일이 발송되었습니다.');
        setPreviewResetUrl(data.previewResetUrl || null);
      }
    } catch {
      setForgotError('이메일 발송 요청 중 오류가 발생했습니다.');
    } finally {
      setForgotBusy(false);
    }
  };

  const handlePasswordOnlyChange = async () => {
    setPwdStatus(null);
    if (!newPassword) {
      setPwdStatus({ type: 'error', text: '새 비밀번호를 입력해주세요.' });
      return;
    }
    if (!validatePassword(newPassword)) {
      setPwdStatus({
        type: 'error',
        text: '비밀번호는 영문, 숫자, 특수문자를 포함하여 8자 이상이어야 합니다.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdStatus({ type: 'error', text: '새 비밀번호가 일치하지 않습니다.' });
      return;
    }

    setPwdBusy(true);
    try {
      const res = await fetch('/api/customer-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'change-password',
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwdStatus({ type: 'error', text: data.error || '비밀번호 변경에 실패했습니다.' });
      } else {
        setNewPassword('');
        setConfirmPassword('');
        setPwdStatus({
          type: 'success',
          text: data.message || '비밀번호가 성공적으로 변경되었습니다.',
        });
      }
    } catch {
      setPwdStatus({ type: 'error', text: '오류가 발생했습니다. 다시 시도해주세요.' });
    } finally {
      setPwdBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileStatus(null);

    if (editPhone && !validatePhoneNumber(editPhone)) {
      setProfileStatus({
        type: 'error',
        text: '올바른 전화번호 형식이 아닙니다. (예: 010-0000-0000)',
      });
      return;
    }

    if (newPassword) {
      if (!validatePassword(newPassword)) {
        setProfileStatus({
          type: 'error',
          text: '비밀번호는 영문, 숫자, 특수문자를 포함하여 8자 이상이어야 합니다.',
        });
        return;
      }
      if (newPassword !== confirmPassword) {
        setProfileStatus({ type: 'error', text: '새 비밀번호가 일치하지 않습니다.' });
        return;
      }
    }

    setProfileBusy(true);
    try {
      const res = await fetch('/api/customer-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-profile',
          name: editName.trim(),
          phone: editPhone.trim(),
          email: editEmail.trim().toLowerCase(),
          birth_date: editBirthDate || null,
          gender: editGender,
          marketing_consent: editConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileStatus({ type: 'error', text: data.error || '수정에 실패했습니다.' });
        setProfileBusy(false);
        return;
      }

      if (newPassword) {
        const pwdRes = await fetch('/api/customer-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'change-password', newPassword }),
        });
        if (pwdRes.ok) {
          setNewPassword('');
          setConfirmPassword('');
        }
      }

      setProfileStatus({ type: 'success', text: '회원정보가 성공적으로 수정되었습니다.' });
      await loadSession();
    } catch {
      setProfileStatus({ type: 'error', text: '오류가 발생했습니다. 다시 시도해주세요.' });
    } finally {
      setProfileBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/customer-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      });
    } catch {}
    setCustomer(null);
    setCouponDetails([]);
    setOrders([]);
    onCustomerChange?.(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-100 bg-white shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="창 닫기"
          className="absolute right-4 top-4 rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
        >
          <X className="h-5 w-5" />
        </button>

        {loadingSession && !customer ? (
          <div className="flex flex-col items-center justify-center p-12 text-gray-500">
            <Loader2 className="h-7 w-7 animate-spin" />
            <p className="mt-2 text-xs font-semibold">회원 정보를 확인하는 중...</p>
          </div>
        ) : customer ? (
          <div className="p-6 sm:p-7">
            {/* 상단 프로필 요약 */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4 pr-8">
              <div className="flex items-center gap-2.5">
                <span
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-sm font-extrabold text-white"
                  style={{ backgroundColor: primaryColor }}
                >
                  {customer.name.slice(0, 1)}
                </span>
                <div>
                  <h3 className="text-lg font-extrabold text-gray-900">{customer.name}님</h3>
                  <p className="text-[11px] text-gray-500">
                    {customer.email || customer.phone} · {customer.phone}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-bold text-gray-600 hover:bg-red-50 hover:text-red-600"
              >
                <LogOut className="h-3.5 w-3.5" />
                로그아웃
              </button>
            </div>

            {/* 로그인 후 탭 */}
            <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-gray-100 p-1">
              <button
                type="button"
                onClick={() => setMemberTab('benefits')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  memberTab === 'benefits'
                    ? 'bg-white text-gray-900 shadow-xs'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                <Gift className="h-3.5 w-3.5" />
                내 혜택 · 주문내역
              </button>
              <button
                type="button"
                onClick={() => setMemberTab('password')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  memberTab === 'password'
                    ? 'bg-white text-gray-900 shadow-xs'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                정보수정 · 비밀번호
              </button>
            </div>

            {memberTab === 'benefits' ? (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                      <Coins className="h-4 w-4 text-amber-600" />
                      사용 가능 포인트
                    </div>
                    <p className="mt-1.5 text-2xl font-extrabold text-amber-950">
                      {Number(customer.points || 0).toLocaleString()}P
                    </p>
                    <p className="mt-0.5 text-[11px] text-amber-700">결제 시 즉시 현금처럼 사용</p>
                  </div>
                  <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-violet-800">
                      <Coffee className="h-4 w-4 text-violet-600" />
                      디지털 단골 스탬프
                    </div>
                    <p className="mt-1.5 text-2xl font-extrabold text-violet-950">
                      {Number(customer.stamps || 0)} / 10개
                    </p>
                    <p className="mt-0.5 text-[11px] text-violet-700">10개 달성 시 3,000원 보상</p>
                  </div>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-gray-800">
                    <TicketPercent className="h-4 w-4 text-rose-500" />
                    보유 시크릿 쿠폰 ({couponDetails.length}장)
                  </div>
                  {couponDetails.length === 0 ? (
                    <p className="mt-2 text-xs text-gray-500">
                      현재 보유 중인 쿠폰이 없습니다. 시즌 문자로 발송되는 시크릿 코드를 입력해보세요.
                    </p>
                  ) : (
                    <div className="mt-2.5 space-y-2">
                      {couponDetails.map((cp) => (
                        <div
                          key={cp.code}
                          className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2"
                        >
                          <div>
                            <p className="text-xs font-bold text-gray-900">
                              {cp.label} (-{cp.discount.toLocaleString()}원)
                            </p>
                            <p className="font-mono text-[11px] text-gray-500">{cp.code}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(cp.code).catch(() => {});
                              setCopiedCode(cp.code);
                              setTimeout(() => setCopiedCode(''), 1800);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-[11px] font-bold text-gray-700 hover:bg-gray-50"
                          >
                            {copiedCode === cp.code ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                복사됨
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                복사
                              </>
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-gray-200 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-gray-800">
                    <ShoppingBag className="h-4 w-4 text-blue-600" />
                    최근 내 주문 내역 ({orders.length}건)
                  </div>
                  {orders.length === 0 ? (
                    <p className="mt-2 text-xs text-gray-500">아직 주문 내역이 없습니다.</p>
                  ) : (
                    <div className="mt-2.5 max-h-48 space-y-2 overflow-y-auto pr-1">
                      {orders.map((ord) => (
                        <div
                          key={ord.id}
                          className="rounded-xl border border-gray-100 bg-gray-50 p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 font-bold text-gray-900">
                            <span className="truncate">{ord.product_name}</span>
                            <span className="shrink-0 text-gray-900">
                              {ord.amount.toLocaleString()}원
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-[11px] text-gray-500">
                            <span>
                              {ord.created_at.slice(0, 10)} · {ord.order_number}
                            </span>
                            <span className="rounded bg-white px-1.5 py-0.5 font-semibold text-gray-700">
                              {ord.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* midcamstone ProfileForm 동일 구조 */
              <form onSubmit={handleSaveProfile} className="mt-5 space-y-5">
                {profileStatus && (
                  <div
                    className={`p-3 rounded-lg text-xs font-medium ${
                      profileStatus.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-red-50 text-red-800 border border-red-200'
                    }`}
                  >
                    {profileStatus.text}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">이름</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3.5 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm text-gray-900"
                    placeholder="홍길동"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">연락처</label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(formatPhoneNumber(e.target.value))}
                    maxLength={13}
                    className="w-full px-3.5 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm text-gray-900"
                    placeholder="010-0000-0000"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    이메일 (비밀번호 찾기용)
                  </label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full px-3.5 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm text-gray-900"
                    placeholder="name@example.com"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-blue-500" />
                    생년월일
                  </label>
                  <p className="text-[11px] text-gray-500 mb-2">
                    ▲ ▼ 버튼을 눌러 날짜를 선택하세요. 길게 누르면 빠르게 이동합니다.
                  </p>
                  <WheelDatePicker
                    defaultValue={editBirthDate || '1985-01-01'}
                    onChange={setEditBirthDate}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-2">성별</label>
                  <div className="flex gap-4">
                    <label className="flex items-center gap-2 cursor-pointer text-sm">
                      <input
                        type="radio"
                        name="edit_gender"
                        value="male"
                        checked={editGender === 'male'}
                        onChange={() => setEditGender('male')}
                        className="w-4 h-4 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                      <span className="text-gray-700">남자</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-sm">
                      <input
                        type="radio"
                        name="edit_gender"
                        value="female"
                        checked={editGender === 'female'}
                        onChange={() => setEditGender('female')}
                        className="w-4 h-4 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                      <span className="text-gray-700">여자</span>
                    </label>
                  </div>
                </div>

                {/* 비밀번호 단독 변경 카드 (midcamstone 동일) */}
                <div className="rounded-xl border border-gray-200 bg-slate-50/70 p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-blue-600" />
                      <span>비밀번호 변경 (선택)</span>
                    </h4>
                    <span className="text-[11px] text-gray-500">
                      임시 비밀번호를 받으신 분은 여기서 바로 변경하세요.
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      새 비밀번호
                    </label>
                    <div className="relative">
                      <input
                        type={showNewPwd ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          if (pwdStatus) setPwdStatus(null);
                        }}
                        className="w-full px-3.5 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm text-gray-900 pr-10"
                        placeholder="새 비밀번호를 입력하세요"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPwd(!showNewPwd)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
                        tabIndex={-1}
                      >
                        {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <PasswordRulesIndicator password={newPassword} />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      새 비밀번호 확인
                    </label>
                    <div className="relative">
                      <input
                        type={showConfirmPwd ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (pwdStatus) setPwdStatus(null);
                        }}
                        className="w-full px-3.5 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm text-gray-900 pr-10"
                        placeholder="새 비밀번호를 한 번 더 입력하세요"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPwd(!showConfirmPwd)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
                        tabIndex={-1}
                      >
                        {showConfirmPwd ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    <PasswordMatchIndicator
                      password={newPassword}
                      passwordConfirm={confirmPassword}
                    />
                  </div>

                  {pwdStatus && (
                    <div
                      className={`p-2.5 rounded-lg text-xs font-medium ${
                        pwdStatus.type === 'success'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-red-50 text-red-800 border border-red-200'
                      }`}
                    >
                      {pwdStatus.text}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={pwdBusy || !newPassword || !allRulesMet || !isMatching}
                      onClick={handlePasswordOnlyChange}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold disabled:opacity-45 disabled:pointer-events-none transition-colors cursor-pointer"
                    >
                      {pwdBusy ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>변경 중...</span>
                        </>
                      ) : (
                        <span>비밀번호만 바로 변경하기</span>
                      )}
                    </button>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-gray-700">
                  <input
                    type="checkbox"
                    checked={editConsent}
                    onChange={(e) => setEditConsent(e.target.checked)}
                    className="h-4 w-4 rounded accent-blue-600"
                  />
                  [선택] 할인쿠폰 및 마케팅 정보 수신 동의
                </label>

                <button
                  type="submit"
                  disabled={profileBusy}
                  className="w-full py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {profileBusy ? '저장 중...' : '회원정보 저장'}
                </button>
              </form>
            )}
          </div>
        ) : guestView === 'login' ? (
          /* midcamstone LoginPage + LoginForm 동일 구조 */
          <div className="p-7 sm:p-9">
            <div className="flex flex-col items-center">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-extrabold text-white shadow-md"
                style={{ backgroundColor: primaryColor }}
              >
                <UserCheck className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-center text-2xl sm:text-3xl font-extrabold text-gray-900">
                로그인
              </h3>
              <p className="mt-1.5 text-center text-sm text-gray-600">
                주문 조회 및 회원 혜택을 위해 로그인해주세요.
              </p>
            </div>

            <form className="mt-7 space-y-5" onSubmit={handleLogin}>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700" htmlFor="cust-login-id">
                    이메일 <span className="text-xs font-normal text-gray-400">(또는 휴대폰 번호)</span>
                  </label>
                  <input
                    id="cust-login-id"
                    type="text"
                    autoComplete="username"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="name@example.com"
                    className="mt-1 appearance-none relative block w-full px-3 py-3 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700" htmlFor="cust-login-pwd">
                    비밀번호
                  </label>
                  <div className="mt-1 relative">
                    <input
                      id="cust-login-pwd"
                      type={showLoginPwd ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="appearance-none relative block w-full px-3 py-3 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPwd(!showLoginPwd)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 transition-colors"
                      tabIndex={-1}
                    >
                      {showLoginPwd ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <input
                    id="cust-remember-me"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded cursor-pointer"
                  />
                  <label
                    htmlFor="cust-remember-me"
                    className="ml-2 block text-sm text-gray-900 cursor-pointer"
                  >
                    로그인 유지
                  </label>
                </div>
                <div className="text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setGuestView('forgot');
                      setAuthError('');
                    }}
                    className="font-medium text-blue-600 hover:text-blue-500 cursor-pointer"
                  >
                    비밀번호를 잊으셨나요?
                  </button>
                </div>
              </div>

              {authError && (
                <div className="text-sm text-center p-3 rounded-md text-red-600 bg-red-50 border border-red-100">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {authBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                로그인
              </button>
            </form>

            {onSwitchToRegister && (
              <div className="text-center mt-6">
                <span className="text-sm text-gray-600">
                  계정이 없으신가요?{' '}
                  <button
                    type="button"
                    onClick={onSwitchToRegister}
                    className="font-medium text-blue-600 hover:text-blue-500 cursor-pointer"
                  >
                    회원가입
                  </button>
                </span>
              </div>
            )}
          </div>
        ) : (
          /* midcamstone ForgotPasswordPage + ForgotPasswordForm 동일 구조 */
          <div className="p-7 sm:p-9">
            <div className="flex flex-col items-center text-center">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-md"
                style={{ backgroundColor: primaryColor }}
              >
                <KeyRound className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-2xl font-extrabold text-gray-900">비밀번호 찾기</h3>
              <p className="mt-1.5 text-sm text-gray-600">
                가입하신 이메일 주소를 입력하시면 비밀번호 재설정 링크를 보내드립니다.
              </p>
            </div>

            {forgotSubmittedEmail ? (
              <div className="mt-6 space-y-5 text-center">
                <div className="mx-auto w-14 h-14 rounded-full bg-indigo-50 border border-indigo-100 flex items-center justify-center">
                  <MailCheck className="w-7 h-7 text-indigo-600" />
                </div>

                <div className="space-y-2">
                  <h4 className="text-lg font-extrabold text-slate-900">안내가 접수되었습니다</h4>
                  <div className="inline-block px-3.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-sm font-bold text-indigo-700">
                    {forgotSubmittedEmail}
                  </div>
                  <p className="text-xs text-slate-600">{forgotMessage}</p>
                </div>

                <ol className="text-left bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      메일함(또는 스팸메일함)에서 <strong className="text-slate-900">비밀번호 재설정 안내</strong> 메일을 열어주세요.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      메일 본문의 <strong className="text-slate-900">새 비밀번호 설정 링크</strong>를 누르면 사용 중인 기기/브라우저와 무관하게 바로 새 비밀번호를 입력할 수 있습니다.
                    </span>
                  </li>
                </ol>

                {previewResetUrl && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-left">
                    <p className="text-[11px] font-bold text-amber-900">
                      체험 모드 안내: 메일 키 미연결 상태이므로 아래 링크로 바로 테스트하실 수 있습니다.
                    </p>
                    <a
                      href={previewResetUrl}
                      onClick={onClose}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      새 비밀번호 설정 링크 바로 열기
                    </a>
                  </div>
                )}

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotSubmittedEmail(null);
                      setPreviewResetUrl(null);
                    }}
                    className="w-full flex items-center justify-center gap-1.5 py-2.5 px-4 border border-slate-300 rounded-lg text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>다른 이메일로 다시 보내기</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuestView('login')}
                    className="w-full py-2.5 px-4 rounded-lg text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 cursor-pointer"
                  >
                    로그인 화면으로 돌아가기
                  </button>
                </div>
              </div>
            ) : (
              <form className="mt-6 space-y-5" onSubmit={handleForgotSubmit}>
                <div>
                  <label className="block text-sm font-medium text-gray-700" htmlFor="cust-forgot-email">
                    이메일
                  </label>
                  <input
                    id="cust-forgot-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="가입하신 이메일 주소를 입력하세요"
                    className="mt-1 appearance-none block w-full px-3 py-3 border border-gray-300 rounded-md placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                  />
                </div>

                {forgotError && (
                  <div className="p-3 text-sm rounded-md border bg-rose-50 text-rose-700 border-rose-200">
                    {forgotError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={forgotBusy}
                  className="w-full flex justify-center py-3 px-4 rounded-md text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {forgotBusy ? <Loader2 className="animate-spin h-5 w-5" /> : '비밀번호 재설정 링크 받기'}
                </button>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setGuestView('login')}
                    className="text-sm font-medium text-blue-600 hover:text-blue-500 cursor-pointer"
                  >
                    로그인 화면으로 돌아가기
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
