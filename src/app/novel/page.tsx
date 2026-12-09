"use client";
import { useEffect, useState, Suspense, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { SourceNovel } from '@/lib/sources/types';
import { useLibrary, LibraryStatus } from '@/lib/hooks/useLibrary';
import { getAllSources } from '@/lib/sourceList';
import { parseNovelDetails } from '@/lib/clientEpubManager';

function formatChapterName(name: string) {
  if (!name) return '';
  const match = name.match(/chapter\s+(\d+(\.\d+)?)/i);
  if (match) return `Ch. ${match[1]}`;
  const matchCh = name.match(/ch\.?\s+(\d+(\.\d+)?)/i);
  if (matchCh) return `Ch. ${matchCh[1]}`;
  if (name.length > 15) return name.substring(0, 15) + '...';
  return name;
}

function NovelDetailsContent() {
  const [novel, setNovel] = useState<SourceNovel | null>(null);
  const [loading, setLoading] = useState(true);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [isSummaryExpanded, setIsSummaryExpanded] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [customCover, setCustomCover] = useState<string>('');
  const CHAPTERS_PER_PAGE = 50;
  const dropdownRef = useRef<HTMLDivElement>(null);
  const pressTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  
  const searchParams = useSearchParams();
  const sourceId = searchParams.get('sourceId') || '4';
  const url = searchParams.get('url');

  useEffect(() => {
    if (url) {
      const stored = localStorage.getItem(`custom-cover-${url}`);
      if (stored) setCustomCover(stored);
    }
  }, [url]);

  const { addNovel, removeNovel, getNovel } = useLibrary();
  const savedNovel = url ? getNovel(url) : undefined;

  const handleLibraryChange = (status: LibraryStatus | 'Remove') => {
    if (!novel || !url) return;
    if (status === 'Remove') {
      removeNovel(url);
    } else {
      addNovel({
        novelUrl: url,
        sourceId: Number(sourceId),
        novelName: novel.novelName || '',
        novelCover: customCover || novel.novelCover || '',
        status,
        totalChapters: novel.chapters?.length || 0
      });
    }
  };

  useEffect(() => {
    if (!url) {
      setLoading(false);
      return;
    }
    
    if (sourceId === '999') {
      parseNovelDetails(url)
        .then(data => {
          setNovel(data);
          setLoading(false);
        })
        .catch(err => {
          console.error(err);
          setLoading(false);
        });
    } else {
      fetch(`/api/novels/chapters?sourceId=${sourceId}&novelUrl=${encodeURIComponent(url)}`)
        .then(r => r.json())
        .then(data => {
          setNovel(data);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    }
  }, [url, sourceId]);

  if (loading) return <div className="loader">Loading Novel Details...</div>;
  if (!novel) return <div className="container"><h2>Novel not found.</h2></div>;

  const lastReadIndex = novel?.chapters?.findIndex(c => c.chapterUrl === savedNovel?.lastChapterUrl) ?? -1;
  const effectiveCover = customCover || savedNovel?.novelCover || novel.novelCover;

  const startPress = () => {
    if (typeof document !== 'undefined') {
      document.body.style.userSelect = 'none';
      document.body.style.webkitUserSelect = 'none';
    }

    pressTimerRef.current = setTimeout(() => {
      if (typeof window !== 'undefined') window.getSelection()?.removeAllRanges();
      
      const newUrl = window.prompt("Enter new cover image URL:", effectiveCover || "");
      if (newUrl) {
        setCustomCover(newUrl);
        localStorage.setItem(`custom-cover-${url}`, newUrl);
        if (savedNovel) {
          addNovel({ ...savedNovel, novelCover: newUrl });
        }
      }
      
      if (typeof document !== 'undefined') {
        document.body.style.userSelect = '';
        document.body.style.webkitUserSelect = '';
      }
    }, 600);
  };

  const cancelPress = () => {
    if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
    if (typeof document !== 'undefined') {
      document.body.style.userSelect = '';
      document.body.style.webkitUserSelect = '';
    }
  };

  return (
    <div style={{ position: 'relative' }}>
      {novel.novelCover && (
        <div 
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '550px',
            backgroundImage: `url(${effectiveCover})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            filter: 'blur(45px)',
            opacity: 0.25,
            zIndex: 0,
            pointerEvents: 'none',
            maskImage: 'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0) 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0) 100%)'
          }}
        />
      )}
      <div className="container" style={{ position: 'relative', zIndex: 1 }}>
        <div className="details-header">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img 
          src={effectiveCover || undefined} 
          alt={novel.novelName} 
          className="details-cover" 
          style={{ cursor: 'pointer', transition: 'transform 0.2s', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
          draggable="false"
          onMouseDown={startPress}
          onMouseUp={cancelPress}
          onMouseLeave={cancelPress}
          onTouchStart={startPress}
          onTouchEnd={cancelPress}
          onContextMenu={(e) => e.preventDefault()}
        />
        <div className="details-info">
          <h1>{novel.novelName}</h1>
          <div className="details-meta">
            <span>Source: {novel.sourceName || getAllSources().find(s => s.id === Number(sourceId))?.name || 'Unknown'}</span>
            {novel.author && <span>Author: {novel.author}</span>}
            {novel.status && <span>Status: {novel.status}</span>}
          </div>
          {novel.genre && (
            <div className="details-meta" style={{ marginTop: '0.5rem' }}>
              {novel.genre.split(',').map(g => g.trim()).filter(Boolean).map(g => (
                <span key={g}>{g}</span>
              ))}
            </div>
          )}
          
          <div className="action-row" style={{ marginTop: '1rem', display: 'flex', gap: '1rem', alignItems: 'stretch' }}>
            {novel.chapters && novel.chapters.length > 0 && (
              <Link 
                href={
                  savedNovel?.lastChapterUrl 
                    ? `/read?sourceId=${sourceId}&novelUrl=${encodeURIComponent(url || '')}&chapterUrl=${encodeURIComponent(savedNovel.lastChapterUrl)}`
                    : `/read?sourceId=${sourceId}&novelUrl=${encodeURIComponent(url || '')}&chapterUrl=${encodeURIComponent(novel.chapters[0].chapterUrl)}`
                }
                className="btn btn-continue"
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="5 3 19 12 5 21 5 3"></polygon>
                </svg>
                {savedNovel?.lastChapterUrl 
                  ? `Continue ${savedNovel.lastChapterName ? `· ${formatChapterName(savedNovel.lastChapterName)}` : ''}`
                  : 'Start Reading'}
              </Link>
            )}

            <div ref={dropdownRef} style={{ position: 'relative' }}>
              <button 
                className="dropdown-toggle"
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                style={{
                  background: 'var(--surface-light)',
                  color: savedNovel ? 'var(--accent-color)' : 'var(--text-main)',
                  border: 'none',
                  padding: '0.75rem 1.5rem',
                  borderRadius: '12px',
                  cursor: 'pointer',
                  fontSize: '1rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  height: '100%'
                }}
              >
                {savedNovel ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                    <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                    <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>
                  </svg>
                )}
                <span className="dropdown-text">{savedNovel?.status || 'Add to Library...'}</span>
              </button>

              {isDropdownOpen && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  marginTop: '0.5rem',
                  right: 0,
                  background: 'var(--surface-color)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '12px',
                  padding: '0.5rem 0',
                  minWidth: '200px',
                  boxShadow: 'var(--shadow-lg)',
                  zIndex: 50
                }}>
                  <div style={{ padding: '0.5rem 1rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '1px' }}>
                    SAVE TO FOLDER
                  </div>
                  {['Reading', 'Completed', 'On-Hold', 'Dropped', 'Plan to Read'].map(status => (
                    <button
                      key={status}
                      onClick={() => { handleLibraryChange(status as any); setIsDropdownOpen(false); }}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '0.5rem 1rem',
                        background: savedNovel?.status === status ? 'var(--accent-transparent)' : 'transparent',
                        color: savedNovel?.status === status ? 'var(--accent-color)' : 'var(--text-main)',
                        border: 'none',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem'
                      }}
                    >
                      {savedNovel?.status === status ? (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12"></polyline>
                        </svg>
                      ) : <span style={{ width: '16px' }} />}
                      {status}
                    </button>
                  ))}
                  {savedNovel && (
                    <button
                      onClick={() => { handleLibraryChange('Remove'); setIsDropdownOpen(false); }}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '0.5rem 1rem',
                        background: 'transparent',
                        color: '#ef4444',
                        border: 'none',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        marginTop: '0.5rem'
                      }}
                    >
                      <span style={{ width: '16px' }} />
                      Unfollow
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div style={{ marginTop: '1rem' }}>
            <div 
              style={{
                color: 'var(--text-muted)',
                lineHeight: 1.5,
                fontSize: '0.95rem',
                display: '-webkit-box',
                WebkitLineClamp: isSummaryExpanded ? 'unset' : 3,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden'
              }}
            >
              {novel.summary}
            </div>
            {novel.summary && novel.summary.length > 200 && (
              <button 
                onClick={() => setIsSummaryExpanded(!isSummaryExpanded)}
                style={{ 
                  background: 'none', 
                  border: 'none', 
                  color: 'var(--accent-color)', 
                  cursor: 'pointer', 
                  padding: 0, 
                  marginTop: '0.5rem', 
                  fontWeight: 600,
                  fontSize: '0.9rem'
                }}
              >
                {isSummaryExpanded ? 'Read less' : 'Read more'}
              </button>
            )}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '2rem', marginBottom: '1rem' }}>
        <h2 style={{ margin: 0, color: 'var(--text-main)' }}>Chapters ({novel.chapters?.length || 0})</h2>
        <button 
          onClick={() => { setSortOrder(o => o === 'asc' ? 'desc' : 'asc'); setCurrentPage(1); }} 
          style={{ background: 'var(--surface-color)', border: '1px solid var(--border-color)', color: 'var(--text-main)', padding: '0.5rem 1rem', borderRadius: '20px', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          {sortOrder === 'asc' ? '↓ Oldest First' : '↑ Newest First'}
        </button>
      </div>
      <div className="chapter-list">
        {(() => {
          if (!novel.chapters) return null;
          const sortedChapters = sortOrder === 'asc' ? novel.chapters : [...novel.chapters].reverse();
          const paginatedChapters = sortedChapters.slice((currentPage - 1) * CHAPTERS_PER_PAGE, currentPage * CHAPTERS_PER_PAGE);
          
          return paginatedChapters.map((ch) => {
            const originalIndex = novel.chapters!.findIndex(c => c.chapterUrl === ch.chapterUrl);
            const isRead = lastReadIndex !== -1 && originalIndex <= lastReadIndex;
            
            return (
              <Link 
                key={originalIndex} 
                href={`/read?sourceId=${sourceId}&novelUrl=${encodeURIComponent(url || '')}&chapterUrl=${encodeURIComponent(ch.chapterUrl)}`} 
                className="chapter-item"
              >
                <span style={{ color: 'var(--text-main)' }}>{ch.chapterName}</span>
                {isRead ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="var(--accent-color)" stroke="var(--accent-color)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                    <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>
                  </svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent-color)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, opacity: 0.7 }}>
                    <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>
                  </svg>
                )}
              </Link>
            );
          });
        })()}
      </div>

      {novel.chapters && novel.chapters.length > CHAPTERS_PER_PAGE && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginTop: '2rem', flexWrap: 'wrap' }}>
          <button 
            onClick={() => setCurrentPage(1)}
            disabled={currentPage === 1}
            style={{ padding: '0.5rem 1rem', borderRadius: '8px', background: 'var(--surface-light)', border: 'none', color: 'var(--text-main)', cursor: currentPage === 1 ? 'not-allowed' : 'pointer', opacity: currentPage === 1 ? 0.5 : 1 }}
          >&laquo;</button>
          <button 
            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            style={{ padding: '0.5rem 1rem', borderRadius: '8px', background: 'var(--surface-light)', border: 'none', color: 'var(--text-main)', cursor: currentPage === 1 ? 'not-allowed' : 'pointer', opacity: currentPage === 1 ? 0.5 : 1 }}
          >&lsaquo;</button>
          
          {Array.from({ length: Math.ceil(novel.chapters.length / CHAPTERS_PER_PAGE) }, (_, i) => i + 1)
            .filter(p => p === 1 || p === Math.ceil(novel.chapters!.length / CHAPTERS_PER_PAGE) || Math.abs(p - currentPage) <= 2)
            .map((p, i, arr) => (
              <div key={p} style={{ display: 'flex', gap: '0.5rem' }}>
                {i > 0 && p - arr[i - 1] > 1 && <span style={{ padding: '0.5rem', color: 'var(--text-muted)' }}>...</span>}
                <button 
                  onClick={() => setCurrentPage(p)}
                  style={{ 
                    padding: '0.5rem 1rem', 
                    borderRadius: '8px', 
                    background: currentPage === p ? 'var(--accent-color)' : 'var(--surface-light)', 
                    border: 'none', 
                    color: currentPage === p ? '#fff' : 'var(--text-main)', 
                    cursor: 'pointer',
                    fontWeight: currentPage === p ? 'bold' : 'normal'
                  }}
                >{p}</button>
              </div>
          ))}

          <button 
            onClick={() => setCurrentPage(p => Math.min(Math.ceil(novel.chapters!.length / CHAPTERS_PER_PAGE), p + 1))}
            disabled={currentPage === Math.ceil(novel.chapters!.length / CHAPTERS_PER_PAGE)}
            style={{ padding: '0.5rem 1rem', borderRadius: '8px', background: 'var(--surface-light)', border: 'none', color: 'var(--text-main)', cursor: currentPage === Math.ceil(novel.chapters!.length / CHAPTERS_PER_PAGE) ? 'not-allowed' : 'pointer', opacity: currentPage === Math.ceil(novel.chapters!.length / CHAPTERS_PER_PAGE) ? 0.5 : 1 }}
          >&rsaquo;</button>
          <button 
            onClick={() => setCurrentPage(Math.ceil(novel.chapters!.length / CHAPTERS_PER_PAGE))}
            disabled={currentPage === Math.ceil(novel.chapters!.length / CHAPTERS_PER_PAGE)}
            style={{ padding: '0.5rem 1rem', borderRadius: '8px', background: 'var(--surface-light)', border: 'none', color: 'var(--text-main)', cursor: currentPage === Math.ceil(novel.chapters!.length / CHAPTERS_PER_PAGE) ? 'not-allowed' : 'pointer', opacity: currentPage === Math.ceil(novel.chapters!.length / CHAPTERS_PER_PAGE) ? 0.5 : 1 }}
          >&raquo;</button>
        </div>
      )}
    </div>
    </div>
  );
}

export default function NovelDetails() {
  return (
    <main>
      <Suspense fallback={<div className="loader">Loading...</div>}>
        <NovelDetailsContent />
      </Suspense>
    </main>
  );
}
