import { NextResponse } from 'next/server';
import { getAllSources } from '@/lib/sourceList';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(getAllSources(), {
    headers: {
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=86400',
    },
  });
}
