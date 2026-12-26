import type { MetadataRoute } from 'next';
import { getReviewLinkPageCount } from '@/lib/review-link-index';
import { schoolPages, source } from '@/lib/school-pages';
import { SITE_URL } from '@/lib/constants';
import manifest from '../../public/data/freshness.json';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const catalog = new Date(source.checkedAt);
  const reviews = new Date(manifest.sources.reviews.catalogReconciledAt);
  const count = getReviewLinkPageCount();
  return [
    { url: SITE_URL + '/', lastModified: catalog, priority: 1 },
    { url: SITE_URL + '/search/', lastModified: catalog, priority: 1 },
    { url: SITE_URL + '/compare/', lastModified: catalog, priority: 0.8 },
    { url: SITE_URL + '/reviews/', lastModified: reviews, priority: 0.8 },
    { url: SITE_URL + '/reviews/all/', lastModified: reviews, priority: 0.7 },
    ...Array.from({ length: Math.max(0, count - 1) }, (_, index) => ({
      url: SITE_URL + '/reviews/all/page/' + (index + 2) + '/', lastModified: reviews, priority: 0.65,
    })),
    ...Array.from(schoolPages().keys(), id => ({
      url: SITE_URL + '/kindergarten/' + id + '/', lastModified: catalog, priority: 0.75,
    })),
    { url: SITE_URL + '/about/', priority: 0.5 },
    { url: SITE_URL + '/privacy/', priority: 0.3 },
  ];
}
