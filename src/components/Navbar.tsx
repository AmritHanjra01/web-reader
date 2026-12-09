"use client";
import Link from 'next/link';
import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useNotifications, sortNovelNotificationsDesc } from '@/lib/contexts/NotificationContext';

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const router = useRouter();
  const { notifications, unreadCount, markAsRead, markNovelAsRead, markAllAsRead } = useNotifications();
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(event.target as Node)) {
        setBellOpen(false);
      }
    };

    if (bellOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [bellOpen]);

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const toggleGroup = (novelUrl: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedGroups(prev => ({ ...prev, [novelUrl]: !prev[novelUrl] }));
  };

  const groupedNotifications = notifications.reduce((acc, n) => {
    if (!acc[n.novelUrl]) {
      acc[n.novelUrl] = {
        novelName: n.novelName,
        sourceId: n.sourceId,
        novelUrl: n.novelUrl,
        chapters: []
      };
    }
    acc[n.novelUrl].chapters.push(n);
    return acc;
  }, {} as Record<string, { novelName: string, sourceId: number, novelUrl: string, chapters: typeof notifications }>);

  const groupedArray = Object.values(groupedNotifications);

  return (
    <nav className="navbar">
      <div className="nav-content" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
        
        {/* Left side: Hamburger */}
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <button className="menu-btn" onClick={() => setMenuOpen(!menuOpen)}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/></svg>
          </button>
        </div>

        {/* Right side: Search Icon, Library Icon, Bell */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <Link href="/search" className="menu-btn" title="Search">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          </Link>
          
          <Link href="/library" className="menu-btn" style={{ textDecoration: 'none' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
          </Link>

          <div style={{ position: 'relative' }} ref={bellRef}>
            <button className="bell-btn" onClick={() => setBellOpen(!bellOpen)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
              {unreadCount > 0 && <span className="badge">{unreadCount}</span>}
            </button>

            {/* Bell Dropdown */}
            {bellOpen && (
              <div className="dropdown-menu notifications-menu">
                <div className="notifications-header">
                  <h3>Updates</h3>
                  <button className="text-btn" onClick={markAllAsRead}>Mark all read</button>
                </div>
                <div className="notifications-list">
                  {groupedArray.length === 0 ? (
                    <p style={{ padding: '1rem', color: 'var(--text-muted)' }}>No updates yet.</p>
                  ) : (
                    groupedArray.map(group => {
                      const unreadInGroup = group.chapters.some(c => !c.read);
                      const isExpanded = expandedGroups[group.novelUrl];
                      return (
                        <div key={group.novelUrl} className={`notification-group ${unreadInGroup ? 'unread' : 'read'}`} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <div className="notification-group-header" onClick={(e) => toggleGroup(group.novelUrl, e)} style={{ padding: '0.75rem 1rem', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ fontWeight: 'bold', color: unreadInGroup ? 'var(--text-color)' : 'var(--text-muted)' }}>
                              {group.novelName}
                              {(() => {
                                const unreadCountForGroup = group.chapters.filter(c => !c.read).length;
                                return unreadCountForGroup > 0 ? (
                                  <span style={{ marginLeft: '0.5rem', fontSize: '0.8rem', backgroundColor: 'var(--primary-color)', color: 'white', padding: '0.1rem 0.4rem', borderRadius: '1rem' }}>
                                    {unreadCountForGroup}
                                  </span>
                                ) : null;
                              })()}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                              <button 
                                onClick={(e) => { e.stopPropagation(); if (unreadInGroup) markNovelAsRead(group.novelUrl); }}
                                style={{ 
                                  background: 'none', 
                                  border: 'none', 
                                  color: unreadInGroup ? 'var(--accent-color)' : 'var(--text-muted)', 
                                  cursor: unreadInGroup ? 'pointer' : 'default', 
                                  padding: '0.2rem',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  opacity: unreadInGroup ? 1 : 0.3
                                }}
                                title={unreadInGroup ? "Mark section as read" : "All read"}
                                disabled={!unreadInGroup}
                              >
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="20 6 9 17 4 12"></polyline>
                                </svg>
                              </button>
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s', color: 'var(--text-muted)' }}>
                                <path d="m6 9 6 6 6-6"/>
                              </svg>
                            </div>
                          </div>
                          {isExpanded && (
                            <div className="notification-group-chapters" style={{ backgroundColor: 'var(--bg-color)' }}>
                              {sortNovelNotificationsDesc(group.chapters).map(n => (
                                <div key={n.id} className={`notification-item ${n.read ? 'read' : 'unread'}`} onClick={() => markAsRead(n.id)} style={{ paddingLeft: '2rem', borderBottom: 'none' }}>
                                  <Link href={`/read?sourceId=${n.sourceId}&novelUrl=${encodeURIComponent(n.novelUrl)}&chapterUrl=${encodeURIComponent(n.chapterUrl)}`} onClick={() => setBellOpen(false)}>
                                    <div style={{ fontSize: '0.9rem', color: n.read ? 'var(--text-muted)' : 'var(--text-color)' }}>{n.chapterName}</div>
                                  </Link>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Hamburger Sidebar Overlay */}
      {menuOpen && (
        <div className="sidebar-overlay" onClick={() => setMenuOpen(false)}>
          <div className="sidebar" onClick={e => e.stopPropagation()}>
            <div className="sidebar-header">
              <h2>Menu</h2>
              <button className="close-btn" onClick={() => setMenuOpen(false)}>&times;</button>
            </div>
            <div className="sidebar-links">
              <Link href="/" onClick={() => setMenuOpen(false)} prefetch={false}>Home</Link>
              <Link href="/library?tab=Reading" onClick={() => setMenuOpen(false)} prefetch={false}>Reading</Link>
              <Link href="/library?tab=Plan to Read" onClick={() => setMenuOpen(false)} prefetch={false}>Plan to Read</Link>
              <Link href="/library?tab=Completed" onClick={() => setMenuOpen(false)} prefetch={false}>Completed</Link>
              <Link href="/library?tab=Local EPUBs" onClick={() => setMenuOpen(false)} prefetch={false}>Local EPUBs</Link>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
