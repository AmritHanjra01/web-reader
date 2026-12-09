"use client";

import { useSearchParams, useRouter } from 'next/navigation';
import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { SourceNovelItem } from '@/lib/sources/types';
import { useLibrary } from '@/lib/hooks/useLibrary';

function SourceSearchRow({ sourceId, sourceName, query }: { sourceId: number, sourceName: string, query: string }) {
  const [results, setResults] = useState<SourceNovelItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [openMenu, setOpenMenu] = useState<number | null>(null);
  const { library, addNovel, removeNovel } = useLibrary();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    
    // Slight random delay to stagger the network requests and avoid browser limit stalls
    const delay = Math.random() * 500;
    
    const timeout = setTimeout(() => {
      fetch(`/api/novels/search?sourceId=${sourceId}&query=${encodeURIComponent(query)}`, { cache: 'no-store' })
        .then(r => r.json())
        .then(data => {
          if (!active) return;
          if (Array.isArray(data)) {
            setResults(data);
          } else if (data && Array.isArray(data.novels)) {
            setResults(data.novels);
          } else {
            setResults([]);
          }
          setLoading(false);
        })
        .catch(() => {
          if (!active) return;
          setError(true);
          setLoading(false);
        });
    }, delay);

    return () => { 
      active = false; 
      clearTimeout(timeout);
    };
  }, [sourceId, query]);

  if (loading) {
    return (
      <div style={{ marginBottom: '2rem' }}>
        <h3>{sourceName}</h3>
        <div className="loader" style={{ margin: '1rem 0', fontSize: '0.9rem' }}>Searching {sourceName}...</div>
      </div>
    );
  }

  if (error || results.length === 0) {
    return null; // Hide empty or failed sources to keep UI clean
  }

  return (
    <div style={{ marginBottom: '2.5rem' }}>
      {openMenu !== null && (
        <div 
          style={{ position: 'fixed', inset: 0, zIndex: 90 }} 
          onClick={() => setOpenMenu(null)}
        />
      )}
      <h3 style={{ marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>
        {sourceName} <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 'normal' }}>({results.length} results)</span>
      </h3>
      <div className="continue-list" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', paddingBottom: '1rem' }}>
        {results.map((novel, i) => {
          const existingNovel = library.find(n => n.novelUrl === novel.novelUrl);
          return (
          <div key={i} className="continue-card" style={{ position: 'relative', zIndex: openMenu === i ? 100 : 1 }}>
            <Link href={`/novel?url=${encodeURIComponent(novel.novelUrl)}&sourceId=${sourceId}`} className="continue-card-link">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={novel.novelCover || undefined} alt={novel.novelName} className="continue-card-img" />
              <div className="continue-card-info">
                <div className="novel-title" style={{ fontSize: '1.1rem' }}>{novel.novelName}</div>
                {novel.latestChapter && (
                  <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                    {novel.latestChapter}
                  </div>
                )}
              </div>
            </Link>
            <button 
              className="text-btn" 
              style={{ fontSize: '1.5rem', color: 'var(--text-main)', padding: '0 0.5rem', cursor: 'pointer', background: 'transparent', border: 'none' }}
              onClick={(e) => {
                e.preventDefault();
                setOpenMenu(openMenu === i ? null : i);
              }}
            >
              ⋮
            </button>

            {openMenu === i && (
              <div style={{
                position: 'absolute', right: '1rem', top: '3.5rem',
                background: 'var(--surface-color)', border: '1px solid var(--border-color)',
                borderRadius: '8px', padding: '0.5rem', zIndex: 100, boxShadow: 'var(--shadow-md)',
                display: 'flex', flexDirection: 'column', minWidth: '150px'
              }}>
                {['Reading', 'Plan to Read', 'Completed'].map(status => (
                  <button 
                    key={status}
                    style={{ 
                      padding: '0.75rem', background: 'transparent', border: 'none', 
                      color: existingNovel?.status === status ? 'var(--accent-color)' : 'var(--text-main)', 
                      fontWeight: existingNovel?.status === status ? 'bold' : 'normal',
                      cursor: 'pointer', textAlign: 'left', fontSize: '0.95rem' 
                    }}
                    onClick={() => { 
                      addNovel({
                        novelUrl: novel.novelUrl,
                        sourceId,
                        novelName: novel.novelName,
                        novelCover: novel.novelCover || '',
                        status: status as 'Reading' | 'Plan to Read' | 'Completed'
                      }); 
                      setOpenMenu(null); 
                    }}
                  >
                    {existingNovel?.status === status ? '✓ ' : ''}{status}
                  </button>
                ))}
                {existingNovel && (
                  <button 
                    style={{ 
                      padding: '0.75rem', background: 'transparent', border: 'none', 
                      borderTop: '1px solid var(--border-color)', marginTop: '0.25rem',
                      color: '#ff3b30', cursor: 'pointer', textAlign: 'left', fontSize: '0.95rem' 
                    }}
                    onClick={() => { removeNovel(novel.novelUrl); setOpenMenu(null); }}
                  >
                    Remove from Library
                  </button>
                )}
              </div>
            )}
          </div>
        )})}
      </div>
    </div>
  );
}

function SearchContent() {
  const searchParams = useSearchParams();
  const query = searchParams.get('q') || '';
  const router = useRouter();
  const [searchInput, setSearchInput] = useState(query);
  const [sources, setSources] = useState<{ id: number; name: string }[]>([]);

  // Browse state
  const [mode, setMode] = useState<'search' | 'browse'>(query ? 'search' : 'browse');
  const [browseSource, setBrowseSource] = useState<number | ''>('');
  const [browseNovels, setBrowseNovels] = useState<SourceNovelItem[]>([]);
  const [browseLoading, setBrowseLoading] = useState(false);

  useEffect(() => {
    fetch('/api/sources', { cache: 'no-store' })
      .then(r => r.json())
      .then(data => setSources(data));
  }, []);

  useEffect(() => {
    if (mode === 'browse' && browseSource !== '') {
      setBrowseLoading(true);
      fetch(`/api/novels/popular?sourceId=${browseSource}`, { cache: 'no-store' })
        .then(r => r.json())
        .then(data => {
          if (Array.isArray(data)) setBrowseNovels(data);
          else if (data && Array.isArray(data.novels)) setBrowseNovels(data.novels);
          else setBrowseNovels([]);
          setBrowseLoading(false);
        })
        .catch(() => setBrowseLoading(false));
    } else {
      setBrowseNovels([]);
    }
  }, [mode, browseSource]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      setMode('search');
      window.location.href = `/search?q=${encodeURIComponent(searchInput.trim())}`;
    }
  };

  const handlePlayRandom = async () => {
    setBrowseLoading(true);

    const getPopularNovels = async (sourceId: number): Promise<SourceNovelItem[]> => {
      try {
        const res = await fetch(`/api/novels/popular?sourceId=${sourceId}`, { cache: 'no-store' });
        const data = await res.json();
        if (Array.isArray(data)) return data;
        if (data && Array.isArray(data.novels)) return data.novels;
      } catch (err) {
        console.error(err);
      }
      return [];
    };

    const hasChapters = async (sourceId: number, novelUrl: string): Promise<boolean> => {
      try {
        const res = await fetch(`/api/novels/chapters?sourceId=${sourceId}&novelUrl=${encodeURIComponent(novelUrl)}`, { cache: 'no-store' });
        if (!res.ok) return false;
        const data = await res.json();
        return data.chapters && data.chapters.length > 0;
      } catch (e) {
        return false;
      }
    };

    if (browseSource !== '') {
      let novelsToTry = browseNovels.length > 0 ? [...browseNovels] : await getPopularNovels(browseSource);
      novelsToTry = novelsToTry.sort(() => 0.5 - Math.random());
      
      for (const novel of novelsToTry.slice(0, 10)) {
        if (await hasChapters(browseSource, novel.novelUrl)) {
          router.push(`/novel?url=${encodeURIComponent(novel.novelUrl)}&sourceId=${browseSource}`);
          return;
        }
      }
      alert("Could not find a novel with chapters after multiple attempts. Try a different source.");
      setBrowseLoading(false);
    } else {
      if (sources.length === 0) {
        setBrowseLoading(false);
        return;
      }
      const shuffledSources = [...sources].sort(() => 0.5 - Math.random());
      
      for (const src of shuffledSources) {
        let novelsToTry = await getPopularNovels(src.id);
        novelsToTry = novelsToTry.sort(() => 0.5 - Math.random());
        
        for (const novel of novelsToTry.slice(0, 3)) {
          if (await hasChapters(src.id, novel.novelUrl)) {
            router.push(`/novel?url=${encodeURIComponent(novel.novelUrl)}&sourceId=${src.id}`);
            return;
          }
        }
      }
      
      alert("No novels with chapters found in any source!");
      setBrowseLoading(false);
    }
  };

  return (
    <>
      {/* Search Input Bar */}
      <form onSubmit={handleSearch} style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', background: 'var(--surface-color)', borderRadius: '20px', padding: '0.5rem 1rem' }}>
          <span style={{ marginRight: '0.5rem', color: 'var(--text-main)', display: 'flex' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          </span>
          <input 
            type="text" 
            placeholder="Search novels..." 
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            style={{ flex: 1, background: 'transparent', border: 'none', color: 'var(--text-main)', outline: 'none', fontSize: '1.2rem', padding: '0.5rem 0' }}
          />
        </div>
      </form>

      {/* Buttons (Browse / Play Random) */}
      <div style={{ display: 'flex', gap: '1rem', marginBottom: mode === 'browse' ? '1.5rem' : '3rem', position: 'relative' }}>
        <div style={{ flex: 1, position: 'relative' }}>
          <select 
            value={browseSource}
            onChange={(e) => {
              setBrowseSource(e.target.value ? Number(e.target.value) : '');
              setMode('browse');
            }}
            style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }}
          >
            <option value="">All Sources (Browse)</option>
            {sources.map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <button className="btn" style={{ width: '100%', pointerEvents: 'none', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.5rem', background: mode === 'browse' ? 'var(--accent-color)' : 'var(--surface-light)', color: mode === 'browse' ? '#ffffff' : 'var(--text-main)', borderRadius: '20px' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100px' }}>
              {browseSource !== '' ? sources.find(s => s.id === browseSource)?.name || 'Browse' : 'Browse'}
            </span>
          </button>
        </div>
        <button onClick={handlePlayRandom} className="btn" style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.5rem', background: 'var(--surface-light)', color: 'var(--text-main)', borderRadius: '20px' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
          Open Random
        </button>
      </div>

      {mode === 'browse' && (
        <div style={{ marginBottom: '2rem' }}>
          {browseLoading ? (
            <div className="loader">Loading...</div>
          ) : browseNovels.length > 0 ? (
            <div className="continue-list" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {browseNovels.map((novel, i) => (
                <Link key={i} href={`/novel?url=${encodeURIComponent(novel.novelUrl)}&sourceId=${browseSource}`} className="continue-card" style={{ padding: 0 }}>
                  <img src={novel.novelCover || undefined} alt={novel.novelName} className="continue-card-img" style={{ borderRadius: '8px' }} />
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
          ) : browseSource !== '' ? (
            <p style={{ color: 'var(--text-muted)' }}>No novels found for this source.</p>
          ) : (
            <p style={{ color: 'var(--text-muted)' }}>Select a source above to browse novels.</p>
          )}
        </div>
      )}

      {mode === 'search' && query && (
        sources.length > 0 ? (
          <div>
            {sources.map(s => (
              <SourceSearchRow key={s.id} sourceId={s.id} sourceName={s.name} query={query} />
            ))}
          </div>
        ) : (
          <div className="loader">Loading sources...</div>
        )
      )}
    </>
  );
}

export default function SearchPage() {
  return (
    <main className="container">
      <Suspense fallback={<div className="loader">Loading...</div>}>
        <SearchContent />
      </Suspense>
    </main>
  );
}
