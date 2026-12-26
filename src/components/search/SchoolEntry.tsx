'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { entrySource, measureWeb } from '@/lib/web-milestones';

function source() {
  return entrySource(document.referrer, location.origin);
}

export function SchoolEntry({ id }: { id: string }) {
  useEffect(() => {
    const timeout = window.setTimeout(() => measureWeb({ name: 'School Page Viewed', source: source() }), 0);
    return () => clearTimeout(timeout);
  }, [id]);
  return (
    <div className="space-y-2 text-center">
      <Link href={'/search/?school=' + id} prefetch={false}
        className="block rounded-2xl bg-emerald-800 px-3 py-4 font-bold text-white hover:bg-emerald-900">
        이 유치원 상세 보기 · 주변과 비교
      </Link>
      <a href={'wherekindergarten://school?id=' + id}
        onClick={() => measureWeb({ name: 'App Link Tapped', source: source() })}
        className="inline-block px-3 py-3 font-semibold text-emerald-900 underline">
        아이폰 앱이 설치되어 있다면 앱에서 열기
      </a>
    </div>
  );
}
