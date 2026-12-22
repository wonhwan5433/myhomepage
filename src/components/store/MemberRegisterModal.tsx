'use client';

import React, { useState } from 'react';
import { X, CheckCircle2, Eye, EyeOff, Calendar } from 'lucide-react';
import { CustomerProfile } from '@/types/store';
import WheelDatePicker from '@/components/WheelDatePicker';
import { validatePassword } from '@/lib/password-policy';
import { formatPhoneNumber, validatePhoneNumber } from '@/lib/validation';
import {
  PasswordRulesIndicator,
  PasswordMatchIndicator,
} from '@/components/PasswordRequirementsChecklist';

interface MemberRegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
  brandName: string;
  primaryColor: string;
  onSuccessCustomer?: (customer: CustomerProfile) => void;
  onSwitchToLogin?: () => void;
}

export default function MemberRegisterModal({
  isOpen,
  onClose,
  brandName,
  primaryColor,
  onSuccessCustomer,
  onSwitchToLogin,
}: MemberRegisterModalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('1985-01-01');
  const [gender, setGender] = useState<'male' | 'female' | ''>('');

  const [termsConsent, setTermsConsent] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [doneInfo, setDoneInfo] = useState<{
    message: string;
    points: number;
    stamps: number;
    coupons: string[];
  } | null>(null);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const passwordMismatch = confirmPassword.length > 0 && password !== confirmPassword;
  const passwordInvalid = password.length > 0 && !validatePassword(password);
  const phoneInvalid = phone.length > 0 && !validatePhoneNumber(phone);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('올바른 이메일 주소를 입력해주세요.');
      return;
    }
    if (!validatePassword(password)) {
      setError('비밀번호는 영문, 숫자, 특수문자를 포함하여 8자 이상이어야 합니다.');
      return;
    }
    if (password !== confirmPassword) {
      setError('비밀번호가 일치하지 않습니다.');
      return;
    }
    if (!name.trim()) {
      setError('이름을 입력해주세요.');
      return;
    }
    if (!validatePhoneNumber(phone)) {
      setError('올바른 전화번호 형식이 아닙니다. (예: 010-1234-5678)');
      return;
    }
    if (!termsConsent || !privacyConsent) {
      setError('필수 약관(이용약관 및 개인정보 수집·이용)에 동의해주세요.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/customer-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'register',
          email: email.trim().toLowerCase(),
          password,
          name: name.trim(),
          phone: phone.trim(),
          birth_date: birthDate || null,
          gender,
          marketing_consent: marketingConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '회원가입 처리에 실패했습니다.');
      } else {
        try {
          const prevRaw = localStorage.getItem('gadoory_checkout_customer_v1');
          const prev = prevRaw ? JSON.parse(prevRaw) : {};
          localStorage.setItem(
            'gadoory_checkout_customer_v1',
            JSON.stringify({
              ...prev,
              name: name.trim(),
              phone: phone.trim(),
            })
          );
        } catch {
          // ignore localStorage write failure
        }

        const cust = (data.customer || {}) as CustomerProfile;
        onSuccessCustomer?.(cust);
        setDoneInfo({
          message: data.message || '회원가입이 완료되었습니다!',
          points: Number(cust.points ?? 1000),
          stamps: Number(cust.stamps ?? 1),
          coupons:
            Array.isArray(cust.coupons) && cust.coupons.length > 0
              ? cust.coupons
              : ['WELCOME3000'],
        });
      }
    } catch {
      setError('네트워크 오류가 발생했습니다. 다시 시도해주세요.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-gray-100 bg-white shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="회원가입 창 닫기"
          className="absolute right-4 top-4 rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
        >
          <X className="h-5 w-5" />
        </button>

        {doneInfo ? (
          <div className="p-8 text-center">
            <div
              className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full text-white"
              style={{ backgroundColor: primaryColor }}
            >
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h3 className="text-2xl font-extrabold text-gray-900">회원가입 완료</h3>
            <p className="mt-2 text-sm text-gray-600">{doneInfo.message}</p>

            <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left">
              <p className="text-xs font-extrabold text-amber-950">🎉 신규 가입 즉시 지급된 혜택</p>
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-white px-3 py-2">
                  <span className="text-[11px] text-gray-500">보유 포인트</span>
                  <p className="font-extrabold text-amber-700">
                    {doneInfo.points.toLocaleString()}P
                  </p>
                </div>
                <div className="rounded-xl bg-white px-3 py-2">
                  <span className="text-[11px] text-gray-500">적립 스탬프</span>
                  <p className="font-extrabold text-violet-700">☕ {doneInfo.stamps}/10개</p>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-amber-900">사용 가능 쿠폰:</span>
                {doneInfo.coupons.map((code) => (
                  <span
                    key={code}
                    className="rounded-md bg-amber-600 px-2 py-0.5 font-mono text-[11px] font-bold text-white"
                  >
                    {code}
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setDoneInfo(null);
                setEmail('');
                setPassword('');
                setConfirmPassword('');
                setName('');
                setPhone('');
                onClose();
              }}
              className="mt-6 w-full rounded-xl py-3.5 text-sm font-bold text-white transition hover:opacity-95"
              style={{ backgroundColor: primaryColor }}
            >
              쇼핑 계속하기
            </button>
          </div>
        ) : (
          <div className="p-7 sm:p-9">
            <div className="flex flex-col items-center">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-extrabold text-white shadow-md"
                style={{ backgroundColor: primaryColor }}
              >
                {brandName.slice(0, 1)}
              </div>
              <h3 className="mt-4 text-center text-2xl sm:text-3xl font-extrabold text-gray-900">
                회원가입
              </h3>
              <p className="mt-1.5 text-center text-sm text-gray-600">
                새로운 계정을 만들고 {brandName} 혜택을 이용하세요.
              </p>
            </div>

            <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
              <div className="space-y-4">
                {/* Email */}
                <div>
                  <label className="block text-sm font-medium text-gray-700" htmlFor="cust-reg-email">
                    이메일 <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="cust-reg-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 appearance-none block w-full px-3 py-3 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    placeholder="name@example.com"
                  />
                </div>

                {/* Password */}
                <div>
                  <label className="block text-sm font-medium text-gray-700" htmlFor="cust-reg-pwd">
                    비밀번호 <span className="text-red-500">*</span>
                  </label>
                  <div className="mt-1 relative">
                    <input
                      id="cust-reg-pwd"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`appearance-none block w-full px-3 py-3 border placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm pr-10 ${
                        passwordInvalid ? 'border-red-400 bg-red-50' : 'border-gray-300'
                      }`}
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-blue-500 transition-colors"
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                  <PasswordRulesIndicator password={password} />
                </div>

                {/* Password Confirm */}
                <div>
                  <label
                    className="block text-sm font-medium text-gray-700"
                    htmlFor="cust-reg-pwd-confirm"
                  >
                    비밀번호 확인 <span className="text-red-500">*</span>
                  </label>
                  <div className="mt-1 relative">
                    <input
                      id="cust-reg-pwd-confirm"
                      name="password_confirm"
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className={`appearance-none block w-full px-3 py-3 border placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm pr-10 ${
                        passwordMismatch ? 'border-red-400 bg-red-50' : 'border-gray-300'
                      }`}
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-blue-500 transition-colors"
                      tabIndex={-1}
                    >
                      {showConfirm ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                  <PasswordMatchIndicator password={password} passwordConfirm={confirmPassword} />
                </div>

                {/* 고객 정보 입력 섹션 (midcamstone 동일 구조) */}
                <div className="pt-4 border-t border-gray-100">
                  <h4 className="text-sm font-semibold text-gray-900 mb-4">고객 정보 입력</h4>
                  <div className="space-y-4">
                    {/* Name */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700" htmlFor="cust-reg-name">
                        이름 <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="cust-reg-name"
                        name="name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="mt-1 appearance-none block w-full px-3 py-3 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                        placeholder="홍길동"
                      />
                    </div>

                    {/* Phone */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700" htmlFor="cust-reg-phone">
                        핸드폰 번호 <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="cust-reg-phone"
                        name="phone_number"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(formatPhoneNumber(e.target.value))}
                        className={`mt-1 appearance-none block w-full px-3 py-3 border rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm placeholder-gray-500 text-gray-900 ${
                          phoneInvalid ? 'border-red-400 bg-red-50' : 'border-gray-300'
                        }`}
                        placeholder="010-1234-5678"
                        maxLength={13}
                      />
                      {phoneInvalid && (
                        <p className="mt-1 text-xs text-red-500 font-medium">
                          올바른 전화번호 형식이 아닙니다.
                        </p>
                      )}
                    </div>

                    {/* Birth Date (WheelDatePicker) */}
                    <div>
                      <label
                        className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-2"
                        htmlFor="cust-reg-birth"
                      >
                        <Calendar className="w-4 h-4 text-blue-500" />
                        생년월일
                      </label>
                      <p className="text-xs text-gray-500 mb-3">
                        ▲ ▼ 버튼을 눌러 날짜를 선택하세요. 길게 누르면 빠르게 이동합니다.
                      </p>
                      <WheelDatePicker
                        name="birth_date"
                        defaultValue="1985-01-01"
                        onChange={setBirthDate}
                      />
                    </div>

                    {/* Gender */}
                    <div>
                      <label
                        className="block text-sm font-medium text-gray-700"
                        htmlFor="cust-reg-gender"
                      >
                        성별
                      </label>
                      <select
                        id="cust-reg-gender"
                        name="gender"
                        value={gender}
                        onChange={(e) =>
                          setGender(
                            e.target.value === 'male' || e.target.value === 'female'
                              ? e.target.value
                              : ''
                          )
                        }
                        className="mt-1 block w-full px-3 py-3 border border-gray-300 text-gray-900 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white"
                      >
                        <option value="">성별을 선택해주세요</option>
                        <option value="male">남성</option>
                        <option value="female">여성</option>
                      </select>
                    </div>

                    {/* 약관 동의 (midcamstone 3종 동일 구조) */}
                    <div className="space-y-3 mt-4 border-t border-gray-100 pt-4">
                      <h4 className="text-sm font-medium text-gray-900">약관 동의</h4>

                      <div className="flex items-start">
                        <div className="flex items-center h-5">
                          <input
                            id="cust-terms-consent"
                            type="checkbox"
                            required
                            checked={termsConsent}
                            onChange={(e) => setTermsConsent(e.target.checked)}
                            className="focus:ring-blue-500 h-4 w-4 text-blue-600 border-gray-300 rounded cursor-pointer"
                          />
                        </div>
                        <div className="ml-3 text-sm">
                          <label
                            htmlFor="cust-terms-consent"
                            className="font-medium text-gray-700 cursor-pointer"
                          >
                            [필수] 이용약관 동의
                          </label>
                        </div>
                      </div>

                      <div className="flex items-start">
                        <div className="flex items-center h-5">
                          <input
                            id="cust-privacy-consent"
                            type="checkbox"
                            required
                            checked={privacyConsent}
                            onChange={(e) => setPrivacyConsent(e.target.checked)}
                            className="focus:ring-blue-500 h-4 w-4 text-blue-600 border-gray-300 rounded cursor-pointer"
                          />
                        </div>
                        <div className="ml-3 text-sm">
                          <label
                            htmlFor="cust-privacy-consent"
                            className="font-medium text-gray-700 cursor-pointer"
                          >
                            [필수] 개인정보 수집 및 이용 동의
                          </label>
                        </div>
                      </div>

                      <div className="flex items-start">
                        <div className="flex items-center h-5">
                          <input
                            id="cust-marketing-consent"
                            type="checkbox"
                            checked={marketingConsent}
                            onChange={(e) => setMarketingConsent(e.target.checked)}
                            className="focus:ring-blue-500 h-4 w-4 text-blue-600 border-gray-300 rounded cursor-pointer"
                          />
                        </div>
                        <div className="ml-3 text-sm">
                          <label
                            htmlFor="cust-marketing-consent"
                            className="font-medium text-gray-700 cursor-pointer"
                          >
                            [선택] 마케팅 정보 수신 동의
                          </label>
                          <p className="text-gray-500 text-xs mt-0.5">
                            새로운 상품과 단골 할인쿠폰·이벤트 소식을 안내해 드립니다.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {error && (
                <div className="text-sm text-rose-600 text-center bg-rose-50 border border-rose-200 p-3 rounded-md">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={
                  loading ||
                  passwordMismatch ||
                  passwordInvalid ||
                  phoneInvalid ||
                  !phone ||
                  !termsConsent ||
                  !privacyConsent
                }
                className="w-full flex justify-center py-3 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? '가입 처리 중...' : '회원가입'}
              </button>
            </form>

            {onSwitchToLogin && (
              <div className="text-center mt-6">
                <span className="text-sm text-gray-600">
                  이미 계정이 있으신가요?{' '}
                  <button
                    type="button"
                    onClick={onSwitchToLogin}
                    className="font-medium text-blue-600 hover:text-blue-500 cursor-pointer"
                  >
                    로그인
                  </button>
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
