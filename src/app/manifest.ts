import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '우리동네 유치원',
    short_name: '우리동네 유치원',
    description:
      '내 주변 유치원의 공시 운영시간과 통학차량을 비교하고, 원별 상담 질문을 정리해 보세요.',
    id: '/',
    scope: '/',
    lang: 'ko',
    start_url: '/search/?source=installed',
    shortcuts: [
      { name: '유치원 찾기', url: '/search/' },
      { name: '내 비교 목록', url: '/compare/' },
    ],
    display: 'standalone',
    background_color: '#f6f5ef',
    theme_color: '#f6f5ef',
    icons: [
      { src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512x512.png', sizes: '512x512', type: 'image/png' },
      { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
    ],
  };
}
