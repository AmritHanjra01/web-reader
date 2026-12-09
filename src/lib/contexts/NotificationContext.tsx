"use client";
import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { useLibrary } from '@/lib/hooks/useLibrary';
import { SourceNovel } from '@/lib/sources/types';

export interface AppNotification {
  id: string;
  novelName: string;
  novelUrl: string;
  chapterName: string;
  chapterUrl: string;
  sourceId: number;
  timestamp: number;
  read: boolean;
}

export function parseChapterNumber(name?: string, url?: string): number {
  if (!name && !url) return 0;
  
  if (name) {
    // 1. First priority: explicit Chapter / Ch / Episode / Ep
    const chMatch = name.match(/(?:chapter|ch|ep|episode)\.?\s*(\d+(?:\.\d+)?)/i);
    if (chMatch && chMatch[1]) {
      return parseFloat(chMatch[1]);
    }
  }

  if (url) {
    // 2. URL Chapter / Ch / Episode / Ep pattern
    const urlChMatch = url.match(/(?:chapter|ch|episode|ep)[-_/]?(\d+(?:\.\d+)?)/i);
    if (urlChMatch && urlChMatch[1]) {
      return parseFloat(urlChMatch[1]);
    }
  }

  if (name) {
    // 3. Volume pattern (fallback if no chapter number was found)
    const volMatch = name.match(/(?:volume|vol)\.?\s*(\d+(?:\.\d+)?)/i);
    if (volMatch && volMatch[1]) {
      return parseFloat(volMatch[1]);
    }

    // 4. Any numeric match in name
    const match = name.match(/(\d+(?:\.\d+)?)/);
    if (match && match[1]) {
      return parseFloat(match[1]);
    }
  }

  if (url) {
    // 5. Any numeric match in URL
    const urlMatch = url.match(/(\d+(?:\.\d+)?)/);
    if (urlMatch && urlMatch[1]) {
      return parseFloat(urlMatch[1]);
    }
  }

  return 0;
}

export function sortNovelNotificationsDesc(notifs: AppNotification[]): AppNotification[] {
  return [...notifs].sort((a, b) => {
    const numA = parseChapterNumber(a.chapterName, a.chapterUrl);
    const numB = parseChapterNumber(b.chapterName, b.chapterUrl);
    if (numA !== numB) return numB - numA;
    return (b.timestamp || 0) - (a.timestamp || 0);
  });
}

interface NotificationContextType {
  notifications: AppNotification[];
  markAsRead: (id: string) => void;
  markNovelAsRead: (novelUrl: string) => void;
  markAllAsRead: () => void;
  unreadCount: number;
}

const NotificationContext = createContext<NotificationContextType>({
  notifications: [],
  markAsRead: () => {},
  markNovelAsRead: () => {},
  markAllAsRead: () => {},
  unreadCount: 0,
});

export const NotificationProvider = ({ children }: { children: React.ReactNode }) => {
  const { library, updateLatestChapter } = useLibrary();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const hasCheckedRef = useRef(false);

  // Load notifications from local storage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('web-reader-notifications');
      if (saved) {
        setNotifications(JSON.parse(saved));
      }
    } catch (e) {}
  }, []);

  const cleanupNotifications = (notifs: AppNotification[]) => {
    const unread = notifs.filter(n => !n.read);
    const read = notifs.filter(n => n.read)
                       .sort((a, b) => b.timestamp - a.timestamp)
                       .slice(0, 3);
    // Combine and sort them to maintain order
    return [...unread, ...read].sort((a, b) => b.timestamp - a.timestamp);
  };

  const saveNotifications = (newNotifs: AppNotification[]) => {
    const cleaned = cleanupNotifications(newNotifs);
    setNotifications(cleaned);
    localStorage.setItem('web-reader-notifications', JSON.stringify(cleaned));
  };

  const markAsRead = (id: string) => {
    const target = notifications.find(n => n.id === id);
    if (!target) return;

    const novelNotifs = notifications.filter(n => n.novelUrl === target.novelUrl);
    const sorted = sortNovelNotificationsDesc(novelNotifs);
    const targetIndex = sorted.findIndex(n => n.id === id);
    const targetNum = parseChapterNumber(target.chapterName, target.chapterUrl);

    const idsToMarkRead = new Set<string>();
    sorted.forEach((n, idx) => {
      const nNum = parseChapterNumber(n.chapterName, n.chapterUrl);
      if (
        n.id === id || 
        (targetIndex !== -1 && idx >= targetIndex) || 
        (targetNum > 0 && nNum > 0 && nNum <= targetNum)
      ) {
        idsToMarkRead.add(n.id);
      }
    });

    saveNotifications(notifications.map(n => idsToMarkRead.has(n.id) ? { ...n, read: true } : n));
  };

  const markNovelAsRead = (novelUrl: string) => {
    saveNotifications(notifications.map(n => n.novelUrl === novelUrl ? { ...n, read: true } : n));
  };

  const markAllAsRead = () => {
    saveNotifications(notifications.map(n => ({ ...n, read: true })));
  };

  // Background checker
  useEffect(() => {
    if (library.length === 0 || hasCheckedRef.current) return;
    
    // Only run this once per session to avoid spamming
    hasCheckedRef.current = true;

    const checkUpdates = async () => {
      let delay = 0;
      const newNotifications: AppNotification[] = [];

      for (const novel of library) {
        // Stagger checks by 1.5 seconds each
        await new Promise(resolve => setTimeout(resolve, delay));
        delay = 1500; 

        try {
          const res = await fetch(`/api/novels/chapters?sourceId=${novel.sourceId}&novelUrl=${encodeURIComponent(novel.novelUrl)}`);
          if (!res.ok) continue;
          
          const data: SourceNovel = await res.json();
          if (data.chapters && data.chapters.length > 0) {
            const latestChapter = data.chapters[data.chapters.length - 1]; // Assuming appended chronologically
            
            // If we don't have a latestKnownChapter yet, just set it without notifying (first load of this feature)
            if (!novel.latestKnownChapterUrl) {
              updateLatestChapter(novel.novelUrl, latestChapter.chapterUrl, latestChapter.chapterName || 'New Chapter', data.chapters.length);
            } 
            // If it differs from the known latest chapter, it's an update!
            else if (novel.latestKnownChapterUrl !== latestChapter.chapterUrl) {
              const knownIndex = data.chapters.findIndex(c => c.chapterUrl === novel.latestKnownChapterUrl);
              const newChapters = knownIndex !== -1 ? data.chapters.slice(knownIndex + 1) : [latestChapter];

              updateLatestChapter(novel.novelUrl, latestChapter.chapterUrl, latestChapter.chapterName || 'New Chapter', data.chapters.length);
              
              const lastReadNum = parseChapterNumber(novel.lastChapterName || '', novel.lastChapterUrl);

              newChapters.slice().reverse().forEach(c => {
                const cNum = parseChapterNumber(c.chapterName, c.chapterUrl);
                const isAlreadyRead = novel.lastChapterUrl && (
                  novel.lastChapterUrl === c.chapterUrl ||
                  (lastReadNum > 0 && cNum > 0 && cNum <= lastReadNum)
                );

                newNotifications.push({
                  id: Date.now().toString() + Math.random().toString(),
                  novelName: novel.novelName,
                  novelUrl: novel.novelUrl,
                  chapterName: c.chapterName || 'New Chapter',
                  chapterUrl: c.chapterUrl,
                  sourceId: novel.sourceId,
                  timestamp: Date.now(),
                  read: !!isAlreadyRead
                });
              });
            }
          }
        } catch (e) {
          console.error("Failed to check updates for", novel.novelName);
        }
      }

      if (newNotifications.length > 0) {
        setNotifications(prev => {
          // Remove duplicates based on chapterUrl
          const prevWithoutDupes = prev.filter(p => !newNotifications.some(n => n.chapterUrl === p.chapterUrl));
          const combined = [...newNotifications, ...prevWithoutDupes];
          const cleaned = cleanupNotifications(combined);
          localStorage.setItem('web-reader-notifications', JSON.stringify(cleaned));
          return cleaned;
        });
      }
    };

    // Delay start by 3 seconds so the main UI loads fast
    setTimeout(checkUpdates, 3000);

  }, [library, updateLatestChapter]);

  // Automatically mark as read if the user reads the chapter
  useEffect(() => {
    if (library.length === 0 || notifications.length === 0) return;

    setNotifications(prev => {
      let changed = false;
      const updated = [...prev];

      for (const novel of library) {
        if (!novel.lastChapterUrl) continue;

        const novelNotifs = updated.filter(n => n.novelUrl === novel.novelUrl);
        if (novelNotifs.length === 0) continue;

        const sorted = sortNovelNotificationsDesc(novelNotifs);
        const targetIndex = sorted.findIndex(n => n.chapterUrl === novel.lastChapterUrl);
        const lastReadNum = parseChapterNumber(novel.lastChapterName || '', novel.lastChapterUrl);

        sorted.forEach((n, idx) => {
          if (!n.read) {
            const nNum = parseChapterNumber(n.chapterName, n.chapterUrl);
            const isMatch = n.chapterUrl === novel.lastChapterUrl;
            const isBelowIndex = targetIndex !== -1 && idx >= targetIndex;
            const isBelowNumber = lastReadNum > 0 && nNum > 0 && nNum <= lastReadNum;

            if (isMatch || isBelowIndex || isBelowNumber) {
              const original = updated.find(item => item.id === n.id);
              if (original && !original.read) {
                original.read = true;
                changed = true;
              }
            }
          }
        });
      }

      if (changed) {
        const cleaned = cleanupNotifications(updated);
        localStorage.setItem('web-reader-notifications', JSON.stringify(cleaned));
        return cleaned;
      }
      return prev;
    });
  }, [library]);

  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <NotificationContext.Provider value={{ notifications, markAsRead, markNovelAsRead, markAllAsRead, unreadCount }}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => useContext(NotificationContext);
