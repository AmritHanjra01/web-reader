import { NextResponse } from 'next/server';
import { sourceManager } from '@/lib/sourceManager';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const sourceId = parseInt(searchParams.get('sourceId') || '114', 10);
  const novelUrl = searchParams.get('novelUrl');
  const chapterUrl = searchParams.get('chapterUrl');

  if (!novelUrl || !chapterUrl) return NextResponse.json({ error: 'novelUrl and chapterUrl are required' }, { status: 400 });

  const scraper = sourceManager(sourceId);
  if (!scraper) return NextResponse.json({ error: 'Source not found' }, { status: 404 });

  try {
    const data = await scraper.parseChapter(novelUrl, chapterUrl);
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=2592000, stale-while-revalidate=86400',
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
