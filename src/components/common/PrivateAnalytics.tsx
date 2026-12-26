'use client';

import { clearWebMeasurement } from '@/lib/web-milestones';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Analytics } from '@vercel/analytics/next';
import { privateEvent, preferenceChange, setWebAnalyticsEnabled, webAnalyticsEnabled } from '@/lib/web-privacy';

function subscribe(listener: () => void) {
  window.addEventListener('storage', listener);
  window.addEventListener(preferenceChange, listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener(preferenceChange, listener);
  };
}

function usePreference() {
  return useSyncExternalStore(subscribe, webAnalyticsEnabled, () => false);
}

export function PrivateAnalytics() {
  const enabled = usePreference();
  useEffect(() => {
    if (!enabled) clearWebMeasurement();
  }, [enabled]);
  return enabled ? <Analytics beforeSend={privateEvent} /> : null;
}

export function WebAnalyticsPreference() {
  const enabled = usePreference();
  const [message, setMessage] = useState('');
  return (
    <div className="mt-3 text-sm leading-relaxed">
      <label className="inline-flex min-h-11 items-center gap-3 font-semibold">
        <input type="checkbox" className="size-5 accent-emerald-700" checked={enabled}
          onChange={event => {
            const requested = event.currentTarget.checked;
            if (!setWebAnalyticsEnabled(requested)) setMessage('브라우저 저장소가 제한되어 있어 분석을 사용하지 않습니다.');
            else if (requested && !webAnalyticsEnabled()) setMessage('기기 개인정보 보호 설정 또는 접속 환경에 따라 분석이 꺼져 있습니다.');
            else setMessage(requested ? '이 브라우저의 웹 분석을 켰습니다.' : '이 브라우저의 웹 분석을 껐습니다.');
          }} />
        웹 이용 분석 허용
      </label>
      <p role="status">{message}</p>
    </div>
  );
}
