"use client";
import { useEffect, useState, useRef, Suspense, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { SourceChapter, SourceNovel } from '@/lib/sources/types';
import { useLibrary } from '@/lib/hooks/useLibrary';
import { useTTS } from '@/lib/hooks/useTTS';
import { parseNovelDetails, parseEpubChapter } from '@/lib/clientEpubManager';
import { extractColors } from 'extract-colors';

function stripHtml(html: string) {
  if (typeof document === 'undefined') return '';
  const tmp = document.createElement("DIV");
  tmp.innerHTML = html;
  return tmp.textContent || tmp.innerText || "";
}

function ReadContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sourceId = searchParams.get('sourceId') || '4';
  const novelUrl = searchParams.get('novelUrl');
  const chapterUrl = searchParams.get('chapterUrl');

  const { updateProgress } = useLibrary();
  const preloadedChapterRef = useRef<SourceChapter & { _url?: string } | null>(null);
  const handleChapterEndRef = useRef<(() => void) | undefined>(undefined);

  // State Declarations
  const [chapter, setChapter] = useState<SourceChapter | null>(null);
  const [novel, setNovel] = useState<SourceNovel | null>(null);
  const [loading, setLoading] = useState(true);
  
  const [fontSize, setFontSize] = useState(1.25);
  const [uiVisible, setUiVisible] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showListeningMode, setShowListeningMode] = useState(false);
  const [listeningBg, setListeningBg] = useState<string | null>(null);
  const [listeningFontSize, setListeningFontSize] = useState<number>(2.2);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  
  const activeChunkRef = useRef<HTMLDivElement>(null);
  const latestProgressRef = useRef(0);
  const progressTextRef = useRef<HTMLSpanElement>(null);
  const progressInputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const [nextChapterUrl, setNextChapterUrl] = useState<string | null>(null);
  const [prevChapterUrl, setPrevChapterUrl] = useState<string | null>(null);

  const [isAutoScrollLocked, setIsAutoScrollLocked] = useState(false);
  const autoPlayPendingUrlRef = useRef<string | null>(null);
  
  const [coverColor, setCoverColor] = useState<{hex: string, isDark: boolean} | null>(null);

  const updateProgressRef = useRef(updateProgress);
  updateProgressRef.current = updateProgress;

  const { play, preload, playPreloaded, hasPreload, pause, resume, stop, skipForward, skipBackward, seekToChunk, isSpeaking, isPaused, isLoading, isPreloading, chunks, currentChunkIndex, speed, setSpeed } = useTTS({ 
    onEnded: () => handleChapterEndRef.current?.() 
  });

  const handleChapterEnd = useCallback(() => {
    if (!nextChapterUrl) {
      play("This was the last available chapter.", "End of Book", novel?.novelName, novel?.novelCover);
      return;
    }

    if (!hasPreload || !preloadedChapterRef.current || preloadedChapterRef.current._url !== nextChapterUrl) {
      // Fallback if not preloaded
      autoPlayPendingUrlRef.current = nextChapterUrl;
      router.push(`/read?sourceId=${sourceId}&novelUrl=${encodeURIComponent(novelUrl || '')}&chapterUrl=${encodeURIComponent(nextChapterUrl)}`);
      return;
    }
    
    // Play preloaded chapter seamlessly
    setTimeout(() => {
      playPreloaded();
      const newUrl = `/read?sourceId=${sourceId}&novelUrl=${encodeURIComponent(novelUrl || '')}&chapterUrl=${encodeURIComponent(nextChapterUrl)}`;
      
      // Update UI state immediately before Next.js routing catches up
      setChapter(preloadedChapterRef.current as any);
      
      // Shallow navigate to update searchParams without unmounting
      router.replace(newUrl, { scroll: false });
    }, 1000);
  }, [hasPreload, nextChapterUrl, playPreloaded, router, sourceId, novelUrl, play, novel]);

  // Extract vibrant cover color for listening mode
  useEffect(() => {
    if (!novel?.novelCover) return;
    const proxyUrl = `/api/image?url=${encodeURIComponent(novel.novelCover)}`;
    
    extractColors(proxyUrl, { crossOrigin: 'anonymous' })
      .then(colors => {
        if (colors && colors.length > 0) {
          // Filter out colors that are too dark or too light, then sort by saturation
          const vibrantColors = colors
            .filter(c => c.lightness > 0.15 && c.lightness < 0.85)
            .sort((a, b) => b.saturation - a.saturation);
            
          const bestColor = vibrantColors.length > 0 ? vibrantColors[0] : colors[0];
          
          // Calculate if dark for text contrast
          const isDark = (bestColor.red * 299 + bestColor.green * 587 + bestColor.blue * 114) / 1000 < 128;
          setCoverColor({ hex: bestColor.hex, isDark });
        }
      })
      .catch(e => {
        console.warn('Could not extract vibrant color from cover art:', e);
      });
  }, [novel?.novelCover]);

  useEffect(() => {
    handleChapterEndRef.current = handleChapterEnd;
  }, [handleChapterEnd]);



  useEffect(() => {
    if (!novelUrl || !chapterUrl) {
      setLoading(false);
      return;
    }

    // Always fetch chapters list to update next/prev URLs even on fast-path
    if (sourceId === '999') {
      parseNovelDetails(novelUrl)
        .then((data: SourceNovel) => {
          setNovel(data);
          if (data.chapters) {
            const currentIndex = data.chapters.findIndex(c => c.chapterUrl === chapterUrl);
            if (currentIndex >= 0) {
              setNextChapterUrl(currentIndex < data.chapters.length - 1 ? data.chapters[currentIndex + 1].chapterUrl : null);
              setPrevChapterUrl(currentIndex > 0 ? data.chapters[currentIndex - 1].chapterUrl : null);
            }
          }
        })
        .catch(console.error);
    } else {
      fetch(`/api/novels/chapters?sourceId=${sourceId}&novelUrl=${encodeURIComponent(novelUrl)}`)
        .then(r => r.json())
        .then((data: SourceNovel) => {
          setNovel(data);
          if (data.chapters) {
            const currentIndex = data.chapters.findIndex(c => c.chapterUrl === chapterUrl);
            if (currentIndex >= 0) {
              setNextChapterUrl(currentIndex < data.chapters.length - 1 ? data.chapters[currentIndex + 1].chapterUrl : null);
              setPrevChapterUrl(currentIndex > 0 ? data.chapters[currentIndex - 1].chapterUrl : null);
            }
          }
        });
    }

    if (preloadedChapterRef.current?._url === chapterUrl) {
      // Fast path: We already have this chapter loaded from background auto-play
      setChapter(preloadedChapterRef.current);
      setLoading(false);
      latestProgressRef.current = 0;
      updateProgressRef.current(novelUrl, chapterUrl, preloadedChapterRef.current.chapterName, 0, novel ? { sourceId: Number(sourceId), novelName: novel.novelName || '', novelCover: novel.novelCover || '', totalChapters: novel.chapters?.length } : undefined);
      
      if (autoPlayPendingUrlRef.current === chapterUrl) {
         const plainText = stripHtml(preloadedChapterRef.current.chapterText);
         play(plainText, preloadedChapterRef.current.chapterName, novel?.novelName, novel?.novelCover);
         autoPlayPendingUrlRef.current = null;
      }
      return;
    }

    setLoading(true);
    latestProgressRef.current = 0;
    if (progressInputRef.current) progressInputRef.current.value = '0';
    if (progressTextRef.current) progressTextRef.current.textContent = '0.0%';
    setUiVisible(false);
    setMenuOpen(false);
    if (autoPlayPendingUrlRef.current !== chapterUrl) {
      setShowListeningMode(false);
    }
    window.scrollTo(0, 0);

    if (sourceId === '999') {
      parseEpubChapter(novelUrl, chapterUrl)
        .then(data => {
          setChapter(data);
          setLoading(false);
          updateProgressRef.current(novelUrl, chapterUrl, data.chapterName, 0, novel ? { sourceId: Number(sourceId), novelName: novel.novelName || '', novelCover: novel.novelCover || '', totalChapters: novel.chapters?.length } : undefined);
          
          if (autoPlayPendingUrlRef.current === chapterUrl) {
             const plainText = stripHtml(data.chapterText);
             play(plainText, data.chapterName, novel?.novelName, novel?.novelCover);
             autoPlayPendingUrlRef.current = null;
          }
        })
        .catch(() => setLoading(false));
    } else {
      fetch(`/api/novels/chapterText?sourceId=${sourceId}&novelUrl=${encodeURIComponent(novelUrl)}&chapterUrl=${encodeURIComponent(chapterUrl)}`)
        .then(r => r.json())
        .then(data => {
          setChapter(data);
          setLoading(false);
          updateProgressRef.current(novelUrl, chapterUrl, data.chapterName, 0, novel ? { sourceId: Number(sourceId), novelName: novel.novelName || '', novelCover: novel.novelCover || '', totalChapters: novel.chapters?.length } : undefined);
          
          if (autoPlayPendingUrlRef.current === chapterUrl) {
             const plainText = stripHtml(data.chapterText);
             play(plainText, data.chapterName, novel?.novelName, novel?.novelCover);
             autoPlayPendingUrlRef.current = null;
          }
        })
        .catch(() => setLoading(false));
    }
  }, [novelUrl, chapterUrl, sourceId]);

  const startPreloadNextChapter = useCallback(() => {
    if (nextChapterUrl && novelUrl && !hasPreload && !isPreloading) {
      if (sourceId === '999') {
        parseEpubChapter(novelUrl, nextChapterUrl)
          .then(data => {
            preloadedChapterRef.current = { ...data, _url: nextChapterUrl };
            preload(stripHtml(data.chapterText), data.chapterName, novel?.novelName, novel?.novelCover);
          })
          .catch(console.error);
      } else {
        fetch(`/api/novels/chapterText?sourceId=${sourceId}&novelUrl=${encodeURIComponent(novelUrl)}&chapterUrl=${encodeURIComponent(nextChapterUrl)}`)
          .then(r => r.json())
          .then(data => {
            preloadedChapterRef.current = { ...data, _url: nextChapterUrl };
            preload(stripHtml(data.chapterText), data.chapterName, novel?.novelName, novel?.novelCover);
          })
          .catch(console.error);
      }
    }
  }, [nextChapterUrl, novelUrl, sourceId, hasPreload, isPreloading, preload, novel]);

  // Background Preloader (Triggers automatically once the current chapter is FULLY loaded)
  useEffect(() => {
    if (showListeningMode && isSpeaking && !isLoading && chunks.length > 0) {
      startPreloadNextChapter();
    }
  }, [showListeningMode, isSpeaking, isLoading, chunks.length, startPreloadNextChapter]);

  // Auto-scroll Listening Mode chunks
  useEffect(() => {
    if (showListeningMode && activeChunkRef.current && !isAutoScrollLocked) {
      activeChunkRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [currentChunkIndex, showListeningMode, isAutoScrollLocked]);

  // Sync scroll progress without React re-renders (Performance fix)
  useEffect(() => {
    const handleScroll = () => {
      const p = (window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight)) * 100;
      latestProgressRef.current = p;
      if (progressInputRef.current) progressInputRef.current.value = String(p);
      if (progressTextRef.current) progressTextRef.current.textContent = `${p.toFixed(1)}%`;
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!novelUrl || !chapterUrl || !chapter) return;
    const interval = setInterval(() => {
      updateProgressRef.current(novelUrl, chapterUrl, chapter.chapterName, latestProgressRef.current, novel ? { sourceId: Number(sourceId), novelName: novel.novelName || '', novelCover: novel.novelCover || '', totalChapters: novel.chapters?.length } : undefined);
    }, 2000);
    return () => clearInterval(interval);
  }, [novelUrl, chapterUrl, chapter, novel, sourceId]);

  if (loading) return <div className="loader" style={{height:'100vh', display:'flex', alignItems:'center', justifyContent:'center'}}>Loading Chapter...</div>;
  if (!chapter) return <div className="container"><h2>Chapter not found.</h2></div>;

  const currentChapterIndex = novel?.chapters?.findIndex(c => c.chapterUrl === chapterUrl) ?? 0;
  const totalChapters = novel?.chapters?.length ?? 1;

  const handlePlayTTS = () => {
    if (!chapter) return;
    if (isSpeaking) {
      if (isPaused) {
        resume();
      } else {
        pause();
      }
    } else {
      const plainText = stripHtml(chapter.chapterText);
      play(plainText, chapter.chapterName, novel?.novelName, novel?.novelCover);
      setShowListeningMode(true);
    }
  };

  const handleStopTTS = () => {
    stop();
    setShowListeningMode(false);
  };

  const goToNextChapter = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!nextChapterUrl) {
      stop();
      play("This was the last available chapter.", "End of Book", novel?.novelName, novel?.novelCover);
      return;
    }

    if (hasPreload && preloadedChapterRef.current?._url === nextChapterUrl) {
       stop();
       setTimeout(() => {
         playPreloaded();
         const newUrl = `/read?sourceId=${sourceId}&novelUrl=${encodeURIComponent(novelUrl || '')}&chapterUrl=${encodeURIComponent(nextChapterUrl)}`;
         setChapter(preloadedChapterRef.current as any);
         router.replace(newUrl, { scroll: false });
       }, 50);
    } else {
       stop();
       autoPlayPendingUrlRef.current = nextChapterUrl;
       router.push(`/read?sourceId=${sourceId}&novelUrl=${encodeURIComponent(novelUrl || '')}&chapterUrl=${encodeURIComponent(nextChapterUrl)}`);
    }
  };

  const goToPrevChapter = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!prevChapterUrl) return;
    
    stop();
    autoPlayPendingUrlRef.current = prevChapterUrl;
    router.push(`/read?sourceId=${sourceId}&novelUrl=${encodeURIComponent(novelUrl || '')}&chapterUrl=${encodeURIComponent(prevChapterUrl)}`);
  };

  return (
    <>
    <div className={uiVisible ? 'reader-ui-visible' : ''} style={{ display: showListeningMode ? 'none' : 'block' }}>
      
      {/* Top Bar (Minimal) */}
      <div className="reader-top-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-color)', borderBottom: 'none' }}>
        <Link href={`/novel?sourceId=${sourceId}&url=${encodeURIComponent(novelUrl || '')}`} style={{ color: 'var(--text-main)', textDecoration: 'none', fontSize: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '40px', height: '40px', borderRadius: '50%', border: '1px solid var(--text-main)' }}>
          &lt;
        </Link>
        <div style={{ flex: 1, textAlign: 'center', fontWeight: 'bold', fontSize: '1.2rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', margin: '0 1rem' }}>
          {chapter?.chapterName || 'Loading...'}
        </div>
        <div style={{ width: '40px' }} /> {/* Spacer to center title */}
      </div>

      {/* Reader Content */}
      <div 
        className="reader-container" 
        style={{ fontSize: `${fontSize}rem`, paddingTop: '80px', paddingBottom: '120px' }} 
        onClick={() => setUiVisible(!uiVisible)}
      >
        {loading ? (
          <div className="loader">Loading chapter...</div>
        ) : (
          chapter ? (
            <div 
              ref={contentRef}
              className="reader-content" 
              dangerouslySetInnerHTML={{ __html: chapter.chapterText }} 
            />
          ) : (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Chapter not found.</div>
          )
        )}
      </div>

      {/* Bottom Floating Pill (Controls) */}
      <div className="reader-controls">
         {/* Prev Chapter */}
         {prevChapterUrl ? (
           <Link href={`/read?sourceId=${sourceId}&novelUrl=${encodeURIComponent(novelUrl || '')}&chapterUrl=${encodeURIComponent(prevChapterUrl)}`} className="control-btn" title="Previous Chapter" style={{ display: 'flex', alignItems: 'center' }}>
             <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
           </Link>
         ) : <div style={{width: '16px'}} />}
         


         {/* TTS Button */}
         {(isSpeaking || isPaused) ? (
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
               <button className="control-btn" onClick={(e) => { e.stopPropagation(); setShowListeningMode(true); }} title="Open Listening Mode" style={{ display: 'flex' }}>
                 <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>
               </button>
               <button className="control-btn" onClick={(e) => { e.stopPropagation(); handlePlayTTS(); }} style={{ display: 'flex' }}>
                 {isPaused ? 
                   <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg> :
                   <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
                 }
               </button>
            </div>
          ) : (
            <button className="control-btn" onClick={(e) => { e.stopPropagation(); handlePlayTTS(); }} title="Listen" style={{ display: 'flex' }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/></svg>
            </button>
          )}

         {/* Next Chapter */}
         {nextChapterUrl ? (
           <Link href={`/read?sourceId=${sourceId}&novelUrl=${encodeURIComponent(novelUrl || '')}&chapterUrl=${encodeURIComponent(nextChapterUrl)}`} className="control-btn" title="Next Chapter" style={{ display: 'flex', alignItems: 'center' }}>
             <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
           </Link>
         ) : <div style={{width: '16px'}} />}
      </div>


    </div>


    {/* Listening Mode Overlay */}
    {showListeningMode && (
      <div className="listening-mode-overlay" onClick={() => setIsSettingsOpen(false)} style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: listeningBg || (coverColor ? coverColor.hex : '#121212'),
        zIndex: 1000,
        display: 'flex', flexDirection: 'column',
        color: listeningBg ? '#ffffff' : (coverColor?.isDark === false ? '#000000' : '#ffffff')
      }}>
        {/* Top Bar */}
        <div style={{ padding: '3rem 1.5rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative' }}>
          <button 
            onClick={handleStopTTS}
            style={{
              position: 'absolute',
              left: '1.5rem',
              top: '3rem',
              background: 'none', border: 'none', color: 'inherit',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', fontSize: '1.5rem', fontWeight: '300', padding: 0
            }}
            title="Close Listening Mode"
          >
            ✕
          </button>

          <button 
            onClick={startPreloadNextChapter}
            disabled={!nextChapterUrl || isPreloading || hasPreload}
            style={{
              position: 'absolute',
              right: '1.5rem',
              top: '3rem',
              background: 'none', border: 'none', color: 'inherit',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: (!nextChapterUrl || isPreloading || hasPreload) ? 'default' : 'pointer',
              opacity: (!nextChapterUrl) ? 0.3 : (hasPreload ? 1 : (isPreloading ? 0.7 : 1)),
              padding: 0
            }}
            title={hasPreload ? "Next Chapter Ready" : (isPreloading ? "Downloading Next Chapter..." : "Download Next Chapter")}
          >
             {hasPreload ? (
               <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
             ) : isPreloading ? (
               <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                 <style>{`@keyframes spin { 100% { transform: rotate(360deg); } } .spinner { animation: spin 2s linear infinite; transform-origin: center; }`}</style>
                 <path className="spinner" d="M21 12a9 9 0 1 1-6.219-8.56"/>
               </svg>
             ) : (
               <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
             )}
          </button>

          <div style={{ fontSize: '0.9rem', color: 'inherit', opacity: 0.7, textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.2rem' }}>
            Listening Mode • CH {currentChapterIndex + 1} / {totalChapters}
          </div>
          <div style={{ fontSize: '1.2rem', color: 'inherit', fontWeight: 'bold', textAlign: 'center', maxWidth: '75%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {chapter?.chapterName || `Chapter ${currentChapterIndex + 1}`}
          </div>
        </div>

        {/* Scrolling Lyrics Area */}
        <div className="listening-scroll-container" style={{ 
          flex: 1, overflowY: 'auto', padding: '0 2rem 160px', scrollBehavior: 'smooth', position: 'relative',
          maskImage: 'linear-gradient(to bottom, transparent 0%, black 15%, black 85%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 15%, black 85%, transparent 100%)'
        }}>
          {isLoading && (
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
              <div className="loader" style={{ marginBottom: '1rem' }}>Loading...</div>
              <div>Combining audio for seamless playback...</div>
            </div>
          )}
          {!isLoading && chunks.map((chunk, i) => {
            const isActive = i === currentChunkIndex;
            const isPast = i < currentChunkIndex;
            
            let textColor = '#ffffff';
            let opacity = 1;
            
            if (isActive) {
               textColor = '#ffffff';
               opacity = 1;
            } else if (isPast) {
               textColor = '#ffffff';
               opacity = 0.5;
            } else {
               textColor = '#000000';
               opacity = 0.7;
            }

            return (
              <div 
                key={i} 
                data-index={i}
                className="listening-chunk"
                ref={isActive ? activeChunkRef : null}
                style={{
                  fontSize: `${listeningFontSize}rem`,
                  fontWeight: '800',
                  color: textColor,
                  opacity: opacity,
                  backgroundColor: 'transparent',
                  padding: '0.75rem 0',
                  margin: 0,
                  transition: 'color 0.3s ease, opacity 0.3s ease, text-shadow 0.3s ease',
                  lineHeight: '1.3',
                  textShadow: isActive ? '0 2px 10px rgba(0,0,0,0.3)' : 'none',
                  letterSpacing: '-0.02em',
                  cursor: 'pointer'
                }}
                onClick={() => seekToChunk(i)}
              >
                {chunk}
              </div>
            );
          })}
        </div>

        {/* Bottom Controls Bar */}
        <div style={{ background: 'transparent', padding: '1rem 0 1.5rem 0', display: 'flex', flexDirection: 'column', color: '#ffffff' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 1.5rem 1rem 1.5rem' }}>
            
            <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-start', gap: '1rem' }}>
              <button
                onClick={() => {
                  if (!isAutoScrollLocked) {
                    setIsAutoScrollLocked(true);
                  } else {
                    const container = document.querySelector('.listening-scroll-container');
                    if (container) {
                      const rect = container.getBoundingClientRect();
                      const centerY = rect.top + rect.height / 2;
                      const chunkEls = document.querySelectorAll('.listening-chunk');
                      
                      let closestIndex = 0;
                      let minDistance = Infinity;

                      chunkEls.forEach((chunkEl) => {
                        const chunkRect = chunkEl.getBoundingClientRect();
                        const chunkCenterY = chunkRect.top + chunkRect.height / 2;
                        const distance = Math.abs(chunkCenterY - centerY);
                        if (distance < minDistance) {
                          minDistance = distance;
                          closestIndex = Number(chunkEl.getAttribute('data-index') || 0);
                        }
                      });

                      seekToChunk(closestIndex);
                    }
                    setIsAutoScrollLocked(false);
                  }
                }}
                style={{
                  background: isAutoScrollLocked ? (coverColor?.isDark === false ? '#000000' : '#ffffff') : 'none', 
                  border: isAutoScrollLocked ? 'none' : '1.5px solid currentColor', 
                  color: isAutoScrollLocked ? (coverColor?.isDark === false ? '#ffffff' : '#000000') : 'inherit',
                  width: '32px', height: '32px', borderRadius: '50%',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer'
                }}
                title={isAutoScrollLocked ? "Play from center" : "Unlock auto-scrolling"}
              >
                {isAutoScrollLocked ? 
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
                  : 
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                }
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '1rem' }}>
              <button onClick={(e) => { e.stopPropagation(); goToPrevChapter(e); }} disabled={!prevChapterUrl}
                    style={{ background: 'none', border: 'none', cursor: prevChapterUrl ? 'pointer' : 'default', color: 'inherit', opacity: prevChapterUrl ? 1 : 0.3, display: 'flex' }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><polygon points="19 20 9 12 19 4 19 20"/><line x1="5" x2="5" y1="19" y2="5" stroke="currentColor" strokeWidth="2"/></svg>
              </button>

              <button onClick={(e) => { e.stopPropagation(); skipBackward(); }} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', display: 'flex' }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><polygon points="11 19 2 12 11 5 11 19"/><polygon points="22 19 13 12 22 5 22 19"/></svg>
              </button>

              <button onClick={(e) => { e.stopPropagation(); handlePlayTTS(); }} style={{ background: '#ffffff', border: 'none', color: listeningBg || (coverColor ? coverColor.hex : '#121212'), width: '64px', height: '64px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', margin: '0 1.5rem', boxShadow: '0 8px 24px rgba(0,0,0,0.2)' }}>
                {isSpeaking && !isPaused ? 
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg> :
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: '4px' }}><polygon points="5 3 19 12 5 21 5 3"/></svg>
                }
              </button>

              <button onClick={(e) => { e.stopPropagation(); skipForward(); }} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', display: 'flex' }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><polygon points="13 19 22 12 13 5 13 19"/><polygon points="2 19 11 12 2 5 2 19"/></svg>
              </button>

              <button onClick={(e) => { e.stopPropagation(); goToNextChapter(e); }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', opacity: nextChapterUrl ? 1 : 0.3, display: 'flex' }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" x2="19" y1="5" y2="19" stroke="currentColor" strokeWidth="2"/></svg>
              </button>
            </div>

            <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', position: 'relative' }}>
              <button 
                onClick={(e) => { e.stopPropagation(); setIsSettingsOpen(!isSettingsOpen); }}
                style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: '0.5rem', display: 'flex' }}
                title="Settings"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>
              </button>

              {isSettingsOpen && (
                <div style={{
                  position: 'absolute', bottom: '100%', right: 0, marginBottom: '1rem',
                  background: 'var(--surface-color)', color: 'var(--text-main)',
                  borderRadius: '16px', padding: '1.5rem', width: '280px',
                  boxShadow: '0 10px 40px rgba(0,0,0,0.5)', zIndex: 100
                }} onClick={(e) => e.stopPropagation()}>
                  
                  <div style={{ marginBottom: '1.5rem' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '0.8rem', opacity: 0.7, textTransform: 'uppercase', letterSpacing: '1px' }}>Speed</div>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      {[0.5, 1, 1.25, 1.5, 2].map(s => (
                        <button key={s} onClick={() => setSpeed(s)} style={{ flex: 1, minWidth: '40px', background: speed === s ? 'var(--accent-color)' : 'var(--surface-light)', color: speed === s ? '#fff' : 'inherit', border: 'none', padding: '0.5rem 0', borderRadius: '8px', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 'bold' }}>{s}x</button>
                      ))}
                    </div>
                  </div>

                  <div style={{ marginBottom: '1.5rem' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '0.8rem', opacity: 0.7, textTransform: 'uppercase', letterSpacing: '1px' }}>Font Size</div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button onClick={() => setListeningFontSize(f => Math.max(1, f - 0.2))} style={{ flex: 1, background: 'var(--surface-light)', border: 'none', color: 'inherit', padding: '0.6rem', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>A-</button>
                      <button onClick={() => setListeningFontSize(f => Math.min(4, f + 0.2))} style={{ flex: 1, background: 'var(--surface-light)', border: 'none', color: 'inherit', padding: '0.6rem', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '1.1rem' }}>A+</button>
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '0.8rem', opacity: 0.7, textTransform: 'uppercase', letterSpacing: '1px' }}>Background</div>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      {[{ label: 'Auto', hex: null }, { label: 'Dark', hex: '#121212' }, { label: 'Slate', hex: '#1e293b' }, { label: 'Navy', hex: '#0f172a' }, { label: 'Red', hex: '#450a0a' }, { label: 'Green', hex: '#14532d' }].map(bg => (
                        <button key={bg.label} onClick={() => setListeningBg(bg.hex)} style={{ width: '36px', height: '36px', borderRadius: '50%', background: bg.hex || 'linear-gradient(135deg, #0ea5e9, #8b5cf6)', border: listeningBg === bg.hex ? '2px solid var(--accent-color)' : '2px solid transparent', cursor: 'pointer', transition: 'transform 0.1s' }} title={bg.label} />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div 
            style={{ height: '24px', margin: '0 3.5rem 0 1.5rem', cursor: 'pointer', display: 'flex', alignItems: 'center', position: 'relative' }}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              seekToChunk(Math.floor(percent * chunks.length));
            }}
            title="Seek audio"
          >
            <div style={{ height: '4px', background: 'currentColor', opacity: 0.2, borderRadius: '2px', width: '100%', position: 'absolute' }} />
            <div style={{ position: 'absolute', left: 0, width: `${((currentChunkIndex + 1) / Math.max(1, chunks.length)) * 100}%`, height: '4px', background: 'currentColor', borderRadius: '2px', transition: 'width 0.3s' }} />
            <div style={{ position: 'absolute', left: `calc(${((currentChunkIndex + 1) / Math.max(1, chunks.length)) * 100}% - 6px)`, width: '12px', height: '12px', background: 'currentColor', borderRadius: '50%', transition: 'left 0.3s', boxShadow: '0 2px 5px rgba(0,0,0,0.3)' }} />
          </div>
        </div>
      </div>
    )}
    </>
  );
}

export default function Read() {
  return (
    <main style={{ padding: 0 }}>
      <Suspense fallback={<div className="loader" style={{height:'100vh', display:'flex', alignItems:'center', justifyContent:'center'}}>Loading...</div>}>
        <ReadContent />
      </Suspense>
    </main>
  );
}
