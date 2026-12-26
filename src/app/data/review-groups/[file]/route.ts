import { publishedGroups } from '@/lib/review-export';
import { REVIEW_GROUPS } from '@/lib/review-groups';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return Array.from({ length: REVIEW_GROUPS }, (_, i) => ({ file: String(i) + '.json' }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const index = Number(file.split('.')[0]);
  if (!Number.isInteger(index) || index < 0 || index >= REVIEW_GROUPS || file !== index + '.json') {
    return new Response(null, { status: 404 });
  }
  return Response.json(publishedGroups().groups[index]);
}
