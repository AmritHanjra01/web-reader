"use client";
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useLibrary, LibraryStatus } from '@/lib/hooks/useLibrary';
import { Suspense, useState, useEffect } from 'react';
import { SourceNovelItem } from '@/lib/sources/types';
import { useSeries } from '@/lib/hooks/useSeries';
import { saveEpub, getPopularEpubs, deleteEpub } from '@/lib/clientEpubManager';

function LibraryContent() {
  const searchParams = useSearchParams();
  const tab = searchParams.get('tab') || 'Reading';
  
  const { library, removeNovel } = useLibrary();
  const filteredLibrary = library.filter(n => n.status === tab as LibraryStatus).sort((a, b) => b.addedAt - a.addedAt);

  const [localEpubs, setLocalEpubs] = useState<SourceNovelItem[]>([]);
  const [loadingEpubs, setLoadingEpubs] = useState(false);
  const [uploading, setUploading] = useState(false);

  const { seriesList, createSeries, deleteSeries, addBookToSeries, removeBookFromSeries, reorderSeries } = useSeries();
  const [newSeriesName, setNewSeriesName] = useState('');
  const [isCreatingSeries, setIsCreatingSeries] = useState(false);
  const [expandedSeries, setExpandedSeries] = useState<Record<string, boolean>>({});
  const [addingToSeries, setAddingToSeries] = useState<string | null>(null);
  const [deletingSeries, setDeletingSeries] = useState<string | null>(null);

  const toggleSeries = (id: string) => {
    setExpandedSeries(prev => ({ ...prev, [id]: !prev[id] }));
  };

  useEffect(() => {
    if (addingToSeries) {
      const handleGlobalClick = () => setAddingToSeries(null);
      // Small timeout to prevent the initial click from triggering this
      setTimeout(() => document.addEventListener('click', handleGlobalClick), 0);
      return () => document.removeEventListener('click', handleGlobalClick);
    }
  }, [addingToSeries]);

  useEffect(() => {
    if (tab === 'Local EPUBs') {
      fetchLocalEpubs();
    }
  }, [tab]);

  const fetchLocalEpubs = () => {
    setLoadingEpubs(true);
    getPopularEpubs()
      .then(data => {
        setLocalEpubs(data);
        setLoadingEpubs(false);
      })
      .catch(() => setLoadingEpubs(false));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.epub')) {
      alert('Please select a valid .epub file.');
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const arrayBuffer = await file.arrayBuffer();
      await saveEpub(file.name, arrayBuffer);
      fetchLocalEpubs();
      e.target.value = '';
    } catch (err: any) {
      alert(err.message || 'Error uploading file');
    } finally {
      setUploading(false);
    }
  };

  if (tab === 'Local EPUBs') {
    return (
      <>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
          <h1>{tab}</h1>
          <div>
            <input 
              type="file" 
              id="epub-upload" 
              accept=".epub" 
              style={{ display: 'none' }} 
              onChange={handleFileUpload}
              disabled={uploading}
            />
            <label htmlFor="epub-upload" className="btn" style={{ cursor: uploading ? 'wait' : 'pointer', background: 'var(--accent-color)', color: 'white', padding: '0.6rem 1.2rem', borderRadius: '20px', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              {uploading ? 'Uploading...' : 'Upload EPUB'}
            </label>
          </div>
        </div>
        
        {deletingSeries && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(5px)', WebkitBackdropFilter: 'blur(5px)' }}>
            <div style={{ background: 'var(--surface-color)', padding: '2rem', borderRadius: '16px', maxWidth: '400px', width: '90%', boxShadow: '0 8px 32px rgba(0,0,0,0.3)', border: '1px solid var(--border-color)' }}>
              <h2 style={{ marginBottom: '1rem', fontSize: '1.4rem' }}>Delete Series</h2>
              <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem', lineHeight: '1.5' }}>
                Would you like to delete just the series grouping, or also delete all the books inside it from your library?
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                <button onClick={() => {
                  deleteSeries(deletingSeries);
                  setDeletingSeries(null);
                }} className="btn" style={{ background: 'var(--surface-light)', color: 'var(--text-main)', padding: '0.8rem', borderRadius: '12px' }}>
                  Delete Series Only
                </button>
                <button onClick={async () => {
                  const s = seriesList.find(s => s.id === deletingSeries);
                  if (s) {
                    for (const url of s.items) {
                      await deleteEpub(url);
                    }
                  }
                  deleteSeries(deletingSeries);
                  setDeletingSeries(null);
                  fetchLocalEpubs();
                }} className="btn" style={{ background: '#ff3b30', color: 'white', padding: '0.8rem', borderRadius: '12px' }}>
                  Delete Series & Books
                </button>
                <button onClick={() => setDeletingSeries(null)} className="btn text-btn" style={{ marginTop: '0.5rem', background: 'transparent', padding: '0.8rem', color: 'var(--text-main)' }}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
        
        {loadingEpubs ? (
          <div className="loader">Loading EPUBs...</div>
        ) : localEpubs.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem', border: '1px dashed var(--border-color)', borderRadius: '12px' }}>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>No EPUB files found in your local storage.</p>
            <label htmlFor="epub-upload" className="btn text-btn" style={{ cursor: 'pointer', color: 'var(--accent-color)' }}>
              Click here to upload your first book
            </label>
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h2 style={{ fontSize: '1.2rem', color: 'var(--text-muted)' }}>Series</h2>
              {isCreatingSeries ? (
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input type="text" value={newSeriesName} onChange={e => setNewSeriesName(e.target.value)} placeholder="Series Name" style={{ padding: '0.4rem 1rem', borderRadius: '20px', border: '1px solid var(--border-color)', background: 'var(--surface-color)', color: 'var(--text-main)' }} />
                  <button onClick={() => { if(newSeriesName) { createSeries(newSeriesName); setNewSeriesName(''); setIsCreatingSeries(false); } }} style={{ background: 'var(--text-main)', color: 'var(--bg-color)', padding: '0.4rem 1.2rem', border: 'none', borderRadius: '20px', fontWeight: 'bold', cursor: 'pointer' }}>Save</button>
                  <button onClick={() => setIsCreatingSeries(false)} style={{ background: 'rgba(255, 59, 48, 0.1)', color: '#ff3b30', border: 'none', padding: '0.4rem 1.2rem', borderRadius: '20px', fontWeight: 'bold', cursor: 'pointer' }}>Cancel</button>
                </div>
              ) : (
                <button onClick={() => setIsCreatingSeries(true)} style={{ background: 'var(--text-main)', color: 'var(--bg-color)', padding: '0.6rem 1.2rem', border: 'none', borderRadius: '20px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.5rem', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', cursor: 'pointer' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                  Create Series
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', marginBottom: '2rem' }}>
              {seriesList.length === 0 && !isCreatingSeries && (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No series created yet. Group books together to organize your reading order.</p>
              )}
              {seriesList.map(series => {
                const seriesBooks = series.items.map(url => localEpubs.find(e => e.novelUrl === url)).filter(Boolean) as SourceNovelItem[];
                const isExpanded = !!expandedSeries[series.id];
                
                return (
                  <div key={series.id} style={{ background: 'var(--surface-light)', borderRadius: '16px', padding: '1.2rem', border: '1px solid var(--border-color)', transition: 'all 0.3s ease', cursor: isExpanded ? 'default' : 'pointer' }} onClick={!isExpanded ? () => toggleSeries(series.id) : undefined}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: isExpanded ? '1.5rem' : '0' }}>
                      <div>
                        <h3 style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span onClick={isExpanded ? () => toggleSeries(series.id) : undefined} style={{ cursor: 'pointer' }}>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ transform: isExpanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }}><polyline points="9 18 15 12 9 6"></polyline></svg>
                          </span>
                          {series.name}
                          <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 'normal' }}>({seriesBooks.length})</span>
                        </h3>
                      </div>
                      {isExpanded && (
                        <button onClick={(e) => { e.stopPropagation(); setDeletingSeries(series.id); }} style={{ color: '#ff3b30', fontSize: '0.9rem', padding: '0.5rem 1rem', background: 'transparent', border: 'none', cursor: 'pointer', fontWeight: '500', borderRadius: '8px' }}>Delete Series</button>
                      )}
                    </div>
                    
                    {!isExpanded && (
                      <div style={{ display: 'flex', marginLeft: '2rem', marginTop: '0.5rem' }}>
                        {seriesBooks.length === 0 ? <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Empty Series</p> : null}
                        {seriesBooks.slice(0, 4).map((novel, idx) => (
                          <img 
                            key={novel.novelUrl} 
                            src={novel.novelCover || undefined} 
                            alt={novel.novelName}
                            style={{ 
                              width: '50px', height: '75px', borderRadius: '6px', objectFit: 'cover', 
                              border: '2px solid var(--surface-light)', 
                              marginLeft: idx === 0 ? '0' : '-20px', 
                              zIndex: 4 - idx,
                              boxShadow: '0 4px 8px rgba(0,0,0,0.2)' 
                            }} 
                          />
                        ))}
                        {seriesBooks.length > 4 && (
                          <div style={{ width: '50px', height: '75px', borderRadius: '6px', background: 'var(--surface-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid var(--surface-light)', marginLeft: '-20px', zIndex: 0, fontSize: '0.9rem', fontWeight: 'bold' }}>
                            +{seriesBooks.length - 4}
                          </div>
                        )}
                      </div>
                    )}

                    {isExpanded && (
                      <div className="continue-list" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginLeft: '2rem' }}>
                        {seriesBooks.length === 0 ? <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No books in this series yet.</p> : null}
                        {seriesBooks.map((novel, idx) => (
                          <div key={novel.novelUrl} className="continue-card" style={{ padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
                            <Link href={`/novel?url=${encodeURIComponent(novel.novelUrl)}&sourceId=999`} style={{ padding: '0.5rem 1rem', flex: 1, display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'inherit', minHeight: '60px' }}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={novel.novelCover || undefined} alt={novel.novelName} className="continue-card-img" style={{ borderRadius: '4px', width: '40px', height: '60px' }} />
                              <div className="continue-card-info" style={{ paddingLeft: '1rem' }}>
                                <div className="novel-title" style={{ fontSize: '1rem' }}>{idx + 1}. {novel.novelName}</div>
                              </div>
                            </Link>
                            <div style={{ display: 'flex', alignItems: 'center', paddingRight: '0.5rem' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                                <button onClick={(e) => { e.preventDefault(); reorderSeries(series.id, novel.novelUrl, 'up'); }} disabled={idx === 0} style={{ background: 'rgba(255,255,255,0.05)', border: 'none', borderRadius: '6px', color: idx === 0 ? 'var(--border-color)' : 'var(--text-main)', cursor: idx === 0 ? 'default' : 'pointer', width: '32px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="18 15 12 9 6 15"></polyline></svg>
                                </button>
                                <button onClick={(e) => { e.preventDefault(); reorderSeries(series.id, novel.novelUrl, 'down'); }} disabled={idx === seriesBooks.length - 1} style={{ background: 'rgba(255,255,255,0.05)', border: 'none', borderRadius: '6px', color: idx === seriesBooks.length - 1 ? 'var(--border-color)' : 'var(--text-main)', cursor: idx === seriesBooks.length - 1 ? 'default' : 'pointer', width: '32px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
                                </button>
                              </div>
                              <button onClick={(e) => { e.preventDefault(); removeBookFromSeries(series.id, novel.novelUrl); }} style={{ background: 'rgba(255, 59, 48, 0.1)', border: 'none', borderRadius: '8px', color: '#ff3b30', cursor: 'pointer', width: '40px', height: '50px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginLeft: '0.5rem' }}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <h2 style={{ fontSize: '1.2rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>Ungrouped Books</h2>
            <div className="continue-list" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {localEpubs.filter(novel => !seriesList.some(s => s.items.includes(novel.novelUrl))).map((novel, i) => (
                <div key={i} className="continue-card" style={{ padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
                  <Link href={`/novel?url=${encodeURIComponent(novel.novelUrl)}&sourceId=999`} style={{ padding: 0, flex: 1, display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={novel.novelCover || undefined} alt={novel.novelName} className="continue-card-img" style={{ borderRadius: '8px 0 0 8px' }} />
                    <div className="continue-card-info" style={{ paddingLeft: '1rem' }}>
                      <div className="novel-title" style={{ fontSize: '1.1rem' }}>{novel.novelName}</div>
                      <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                        EPUB File
                      </div>
                    </div>
                  </Link>
                  {seriesList.length > 0 && (
                    <div style={{ position: 'relative', paddingRight: '1rem', zIndex: addingToSeries === novel.novelUrl ? 11 : 1 }}>
                      <button 
                        onClick={(e) => { e.preventDefault(); e.nativeEvent.stopPropagation(); setAddingToSeries(addingToSeries === novel.novelUrl ? null : novel.novelUrl); }}
                        style={{ background: 'var(--surface-light)', border: '1px solid var(--border-color)', borderRadius: '50%', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-color)', transition: 'background 0.2s' }}
                        title="Add to Series"
                        onMouseOver={e => e.currentTarget.style.background = 'var(--surface-color)'}
                        onMouseOut={e => e.currentTarget.style.background = 'var(--surface-light)'}
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                      </button>
                      
                      {addingToSeries === novel.novelUrl && (
                        <div 
                          onClick={(e) => e.nativeEvent.stopPropagation()}
                          style={{ position: 'absolute', right: '1rem', top: '45px', background: 'var(--surface-light)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '0.5rem', zIndex: 11, boxShadow: '0 8px 24px rgba(0,0,0,0.2)', width: '200px', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}
                        >
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '0.4rem 0.6rem', marginBottom: '0.2rem', borderBottom: '1px solid var(--border-color)' }}>Select Series</div>
                          {seriesList.map(s => (
                            <button 
                              key={s.id} 
                              onClick={(e) => { e.preventDefault(); addBookToSeries(s.id, novel.novelUrl); setAddingToSeries(null); }}
                              style={{ background: 'transparent', border: 'none', color: 'var(--text-color)', textAlign: 'left', padding: '0.6rem', borderRadius: '6px', cursor: 'pointer', fontWeight: '500' }}
                              onMouseOver={e => e.currentTarget.style.background = 'var(--surface-color)'}
                              onMouseOut={e => e.currentTarget.style.background = 'transparent'}
                            >
                              {s.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <h1 style={{ marginBottom: '2rem' }}>{tab} Library</h1>
      
      {filteredLibrary.length === 0 ? (
        <p style={{ color: 'var(--text-muted)' }}>No novels in this category.</p>
      ) : (
        <div className="novel-grid">
          {filteredLibrary.map((novel, i) => (
            <div key={i} style={{ position: 'relative' }}>
              <Link 
                href={
                  tab === 'Reading' && novel.lastChapterUrl 
                    ? `/read?sourceId=${novel.sourceId}&novelUrl=${encodeURIComponent(novel.novelUrl)}&chapterUrl=${encodeURIComponent(novel.lastChapterUrl)}` 
                    : `/novel?url=${encodeURIComponent(novel.novelUrl)}&sourceId=${novel.sourceId}`
                } 
                className="novel-card"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={novel.novelCover || undefined} alt={novel.novelName} className="novel-cover" />
                <div className="novel-info">
                  <div className="novel-title">{novel.novelName}</div>
                  {novel.lastChapterName && tab === 'Reading' && (
                    <div style={{ fontSize: '0.85rem', color: 'var(--accent-color)', marginTop: '0.5rem' }}>
                      {novel.lastChapterName}
                      {novel.totalChapters ? ` / ${novel.totalChapters} Ch` : ''}
                      {' '}({Math.round(novel.scrollProgress || 0)}%)
                    </div>
                  )}
                  {tab !== 'Reading' && novel.totalChapters ? (
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                      {novel.totalChapters} Chapters
                    </div>
                  ) : null}
                </div>
              </Link>
              <button 
                onClick={() => removeNovel(novel.novelUrl)}
                style={{ position: 'absolute', top: '10px', right: '10px', background: 'rgba(0,0,0,0.5)', color: 'white', border: 'none', borderRadius: '50%', width: '30px', height: '30px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                &times;
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default function LibraryPage() {
  return (
    <main className="container">
      <Suspense fallback={<div>Loading Library...</div>}>
        <LibraryContent />
      </Suspense>
    </main>
  );
}
