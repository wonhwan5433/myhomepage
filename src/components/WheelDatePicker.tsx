'use client';

import { useState, useRef, useEffect } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';

interface SpinnerColumnProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (val: number) => void;
}

function SpinnerColumn({ label, value, min, max, onChange }: SpinnerColumnProps) {
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentVal = useRef(value);

  useEffect(() => {
    currentVal.current = value;
  }, [value]);

  const step = (dir: 1 | -1) => {
    const next = currentVal.current + dir;
    const clamped = next < min ? max : next > max ? min : next;
    currentVal.current = clamped;
    onChange(clamped);
  };

  const startHold = (dir: 1 | -1) => {
    if (timeoutRef.current || intervalRef.current) return;
    step(dir);
    timeoutRef.current = setTimeout(() => {
      intervalRef.current = setInterval(() => step(dir), 80);
    }, 400);
  };

  const stopHold = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    intervalRef.current = null;
    timeoutRef.current = null;
  };

  useEffect(() => () => stopHold(), []);

  return (
    <div className="flex flex-col items-center flex-1 select-none">
      <button
        type="button"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          startHold(1);
        }}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        className="w-full flex justify-center items-center py-3 text-gray-400 hover:text-indigo-500 hover:bg-indigo-50 rounded-xl transition-colors active:bg-indigo-100"
        aria-label={`${label} 올리기`}
      >
        <ChevronUp size={28} strokeWidth={2.5} />
      </button>

      <div className="py-2 flex items-baseline justify-center gap-1">
        <span className="text-3xl font-bold text-indigo-600 tabular-nums leading-none">{value}</span>
        <span className="text-sm font-medium text-indigo-400">{label}</span>
      </div>

      <button
        type="button"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          startHold(-1);
        }}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        className="w-full flex justify-center items-center py-3 text-gray-400 hover:text-indigo-500 hover:bg-indigo-50 rounded-xl transition-colors active:bg-indigo-100"
        aria-label={`${label} 내리기`}
      >
        <ChevronDown size={28} strokeWidth={2.5} />
      </button>
    </div>
  );
}

interface SpinnerDatePickerProps {
  name?: string;
  defaultValue?: string;
  onChange?: (date: string) => void;
}

export default function WheelDatePicker({ name, defaultValue, onChange }: SpinnerDatePickerProps) {
  const currentYear = new Date().getFullYear();

  const parseDefault = () => {
    if (!defaultValue) return { y: 1985, m: 1, d: 1 };
    const [y, m, d] = defaultValue.split('-').map(Number);
    return { y: y || 1985, m: m || 1, d: d || 1 };
  };

  const init = parseDefault();
  const [year, setYear] = useState(init.y);
  const [month, setMonth] = useState(init.m);
  const [day, setDay] = useState(init.d);

  const maxDay = new Date(year, month, 0).getDate();

  useEffect(() => {
    if (day > maxDay) {
      const timer = setTimeout(() => {
        setDay(maxDay);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [maxDay, day]);

  const formatted = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  useEffect(() => {
    if (onChange) {
      onChange(formatted);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formatted]);

  return (
    <div className="border-2 border-gray-100 rounded-3xl overflow-hidden shadow-lg bg-white max-w-[340px] mx-auto">
      <div className="flex px-3 pt-2 pb-1 divide-x divide-gray-100">
        <SpinnerColumn
          label="년"
          value={year}
          min={1900}
          max={currentYear}
          onChange={setYear}
        />
        <SpinnerColumn
          label="월"
          value={month}
          min={1}
          max={12}
          onChange={setMonth}
        />
        <SpinnerColumn
          label="일"
          value={day}
          min={1}
          max={maxDay}
          onChange={setDay}
        />
      </div>

      <input type="hidden" name={name} value={formatted} />

      <div className="bg-gradient-to-r from-indigo-600 to-indigo-500 mx-3 mb-3 rounded-2xl p-3 text-center text-white font-bold text-lg tracking-widest shadow-inner">
        {year}년 {month}월 {day}일
      </div>
    </div>
  );
}
