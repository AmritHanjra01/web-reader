"use client";
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { SourceNovelItem } from '@/lib/sources/types';
import { useLibrary } from '@/lib/hooks/useLibrary';

export default function Home() {
  const [sources, setSources] = useState<{ id: number; name: string }[]>([]);
  const [selectedSource, setSelectedSource] = useState<number>(4);
  const [query, setQuery] = useState('');
  
  const [popularNovels, setPopularNovels] = useState<SourceNovelItem[]>([]);
  const [loadingPopular, setLoadingPopular] = useState(true);

  // Library state
  const { library, removeNovel } = useLibrary();
  const continueReading = library.filter(n => n.status === 'Reading').sort((a, b) => b.addedAt - a.addedAt);

  useEffect(() => {
    fetch('/api/sources', { cache: 'no-store' })
      .then(r => r.json())
      .then(data => setSources(data));
  }, []);

  useEffect(() => {
    setLoadingPopular(true);
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    fetch(`${baseUrl}/api/novels/popular?sourceId=${selectedSource}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data)) {
          setPopularNovels(data);
        } else if (data && Array.isArray(data.novels)) {
          setPopularNovels(data.novels);
        } else {
          setPopularNovels([]);
        }
        setLoadingPopular(false);
      })
      .catch(() => {
        setPopularNovels([]);
        setLoadingPopular(false);
      });
  }, [selectedSource]);



  const heroNovel = popularNovels[0];
  const mostViewed = popularNovels.slice(1);

  return (
    <main className="container">
      <>
        {/* Hero Section */}
          {!loadingPopular && heroNovel && (
            <Link href={`/novel?url=${encodeURIComponent(heroNovel.novelUrl)}&sourceId=${selectedSource}`} className="hero-banner">
              <div className="hero-bg" style={{ backgroundImage: `url(${heroNovel.novelCover})` }} />
              <div className="hero-content">
                <span className="hero-badge">#1 Trending</span>
                <h2>{heroNovel.novelName}</h2>
              </div>
            </Link>
          )}

          {/* Continue Reading Section */}
          {continueReading.length > 0 && (
            <div style={{ marginTop: '3rem' }}>
              <h2 style={{ marginBottom: '1.5rem' }}>Continue Reading</h2>
              <div className="continue-list">
                {continueReading.map((novel, i) => (
                  <div key={i} className="continue-card">
                    <Link 
                      href={
                        novel.lastChapterUrl 
                          ? `/read?sourceId=${novel.sourceId}&novelUrl=${encodeURIComponent(novel.novelUrl)}&chapterUrl=${encodeURIComponent(novel.lastChapterUrl)}` 
                          : `/novel?url=${encodeURIComponent(novel.novelUrl)}&sourceId=${novel.sourceId}`
                      } 
                      className="continue-card-link"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={novel.novelCover || undefined} alt={novel.novelName} className="continue-card-img" />
                      <div className="continue-card-info">
                        <div className="novel-title">{novel.novelName}</div>
                        <div className="continue-card-progress">
                          {novel.lastChapterName ? `${novel.lastChapterName}` : 'Start reading...'}
                          {novel.totalChapters ? ` / ${novel.totalChapters} Ch` : ''}
                          {novel.scrollProgress !== undefined ? ` • ${Math.round(novel.scrollProgress)}%` : ''}
                        </div>
                      </div>
                    </Link>
                    <button 
                      className="continue-card-remove"
                      onClick={() => removeNovel(novel.novelUrl)}
                      title="Remove from Reading"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Most Viewed Section */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '1.5rem', marginTop: '3rem' }}>
            <h2>Most Viewed</h2>
          </div>
          {loadingPopular ? (
            <div className="loader">Loading Popular Novels...</div>
          ) : (
            <div className="continue-list">
              {mostViewed.slice(0, 8).map((novel, i) => (
                <Link key={i} href={`/novel?url=${encodeURIComponent(novel.novelUrl)}&sourceId=${selectedSource}`} className="continue-card" style={{ padding: 0 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={novel.novelCover || undefined} alt={novel.novelName} className="continue-card-img" />
                  <div className="continue-card-info" style={{ paddingLeft: '1rem' }}>
                    <div className="novel-title" style={{ fontSize: '1.1rem' }}>{novel.novelName}</div>
                    {novel.latestChapter && (
                      <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                        {novel.latestChapter}
                      </div>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
    </main>
  );
}
