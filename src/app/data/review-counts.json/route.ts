import { publishedGroups } from '@/lib/review-export';

export const dynamic = 'force-static';

export function GET() {
  return Response.json(publishedGroups().index);
}
