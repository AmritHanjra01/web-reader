import { useState, useEffect } from 'react';

export type LibraryStatus = 'Reading' | 'Plan to Read' | 'Completed' | 'On-Hold' | 'Dropped';

export interface LibraryNovel {
  novelUrl: string;
  sourceId: number;
  novelName: string;
  novelCover: string;
  status: LibraryStatus;
  lastChapterUrl?: string;
  lastChapterName?: string;
  scrollProgress?: number;
  addedAt: number;
  latestKnownChapterUrl?: string;
  latestKnownChapterName?: string;
  totalChapters?: number;
}

export function useLibrary() {
  const [library, setLibrary] = useState<LibraryNovel[]>([]);

  useEffect(() => {
    try {
      const data = localStorage.getItem('web-reader-library');
      if (data) {
        setLibrary(JSON.parse(data));
      }
    } catch (e) {
      console.error('Failed to parse or access library data', e);
    }
  }, []);

  const saveLibrary = (newLibrary: LibraryNovel[]) => {
    setLibrary(newLibrary);
    localStorage.setItem('web-reader-library', JSON.stringify(newLibrary));
  };

  const addNovel = (novel: Omit<LibraryNovel, 'addedAt'>) => {
    setLibrary(prev => {
      const existingIndex = prev.findIndex(n => n.novelUrl === novel.novelUrl);
      let newLibrary = [...prev];
      if (existingIndex >= 0) {
        newLibrary[existingIndex] = { ...newLibrary[existingIndex], ...novel };
      } else {
        newLibrary.push({ ...novel, addedAt: Date.now() });
      }
      localStorage.setItem('web-reader-library', JSON.stringify(newLibrary));
      return newLibrary;
    });
  };

  const removeNovel = (novelUrl: string) => {
    setLibrary(prev => {
      const newLibrary = prev.filter(n => n.novelUrl !== novelUrl);
      localStorage.setItem('web-reader-library', JSON.stringify(newLibrary));
      return newLibrary;
    });
  };

  const updateProgress = (
    novelUrl: string, 
    chapterUrl: string, 
    chapterName: string, 
    scrollProgress: number,
    autoAddDetails?: { sourceId: number, novelName: string, novelCover: string, totalChapters?: number }
  ) => {
    setLibrary(prev => {
      const existingIndex = prev.findIndex(n => n.novelUrl === novelUrl);
      if (existingIndex >= 0) {
        let newLibrary = [...prev];
        newLibrary[existingIndex] = {
          ...newLibrary[existingIndex],
          lastChapterUrl: chapterUrl,
          lastChapterName: chapterName,
          scrollProgress
        };
        localStorage.setItem('web-reader-library', JSON.stringify(newLibrary));
        return newLibrary;
      } else if (autoAddDetails) {
        const newLibrary = [...prev, {
          novelUrl,
          sourceId: autoAddDetails.sourceId,
          novelName: autoAddDetails.novelName,
          novelCover: autoAddDetails.novelCover,
          totalChapters: autoAddDetails.totalChapters,
          status: 'Reading' as LibraryStatus,
          lastChapterUrl: chapterUrl,
          lastChapterName: chapterName,
          scrollProgress,
          addedAt: Date.now()
        }];
        localStorage.setItem('web-reader-library', JSON.stringify(newLibrary));
        return newLibrary;
      }
      return prev;
    });
  };

  const updateLatestChapter = (novelUrl: string, latestUrl: string, latestName: string, totalChapters?: number) => {
    setLibrary(prev => {
      const existingIndex = prev.findIndex(n => n.novelUrl === novelUrl);
      if (existingIndex >= 0) {
        let newLibrary = [...prev];
        newLibrary[existingIndex] = {
          ...newLibrary[existingIndex],
          latestKnownChapterUrl: latestUrl,
          latestKnownChapterName: latestName,
          ...(totalChapters !== undefined ? { totalChapters } : {})
        };
        localStorage.setItem('web-reader-library', JSON.stringify(newLibrary));
        return newLibrary;
      }
      return prev;
    });
  };

  const getNovel = (novelUrl: string) => library.find(n => n.novelUrl === novelUrl);

  return { library, addNovel, removeNovel, updateProgress, updateLatestChapter, getNovel };
}
