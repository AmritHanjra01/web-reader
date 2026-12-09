import { useState, useRef, useCallback, useEffect } from 'react';

function splitIntoChunks(text: string): string[] {
  const sentenceRegex = /[^.!?\n]+[.!?\n]+/g;
  let rawChunks = text.match(sentenceRegex) || [];
  if (rawChunks.length === 0) rawChunks = [text];
  
  const finalChunks: string[] = [];
  rawChunks.forEach(chunk => {
    let currentChunk = chunk.trim();
    while (currentChunk.length > 200) {
      let splitPoint = currentChunk.lastIndexOf(' ', 200);
      if (splitPoint === -1) splitPoint = 200;
      finalChunks.push(currentChunk.substring(0, splitPoint).trim());
      currentChunk = currentChunk.substring(splitPoint).trim();
    }
    if (currentChunk.length > 0) finalChunks.push(currentChunk);
  });
  return finalChunks;
}

export function useTTS(options?: { onEnded?: () => void }) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isPreloading, setIsPreloading] = useState(false);
  const [chunks, setChunks] = useState<string[]>([]);
  const [currentChunkIndex, setCurrentChunkIndex] = useState(0);
  const [speed, setSpeed] = useState(1.25);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const chunkTimesRef = useRef<{ start: number; end: number }[]>([]);
  const intentRef = useRef<'play' | 'pause' | 'stop'>('stop');

  // Preload Storage
  const preloadRef = useRef<{ url: string; chunkTimes: { start: number; end: number }[], chunks: string[], title: string, artist: string, coverUrl: string } | null>(null);

  useEffect(() => {
    audioRef.current = new Audio();
    if ('mediaSession' in navigator) {
      navigator.mediaSession.setActionHandler('nexttrack', skipForward);
      navigator.mediaSession.setActionHandler('previoustrack', skipBackward);
    }
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
      if (preloadRef.current) {
        URL.revokeObjectURL(preloadRef.current.url);
      }
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      const currentTime = audio.currentTime;
      const times = chunkTimesRef.current;
      for (let i = 0; i < times.length; i++) {
        if (currentTime >= times[i].start && currentTime <= times[i].end) {
          setCurrentChunkIndex(i);
          break;
        }
      }
    };

    const handleEnded = () => {
      setIsSpeaking(false);
      setIsPaused(false);
      if (options?.onEnded) options.onEnded();
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);
    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [options?.onEnded]);

  const processAudioText = async (text: string) => {
    const newChunks = splitIntoChunks(text);
    const buffers: ArrayBuffer[] = [];
    const batchSize = 5;
    for (let i = 0; i < newChunks.length; i += batchSize) {
      const batch = newChunks.slice(i, i + batchSize);
      const batchPromises = batch.map(chunk => 
        fetch(`/api/tts?text=${encodeURIComponent(chunk)}`).then(r => r.arrayBuffer())
      );
      const batchResults = await Promise.all(batchPromises);
      buffers.push(...batchResults);
    }

    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = audioContextRef.current;
    
    let currentTime = 0;
    const chunkTimes: { start: number; end: number }[] = [];
    
    for (let i = 0; i < buffers.length; i++) {
      const audioBuffer = await ctx.decodeAudioData(buffers[i].slice(0));
      chunkTimes.push({ start: currentTime, end: currentTime + audioBuffer.duration });
      currentTime += audioBuffer.duration;
    }

    const blob = new Blob(buffers, { type: 'audio/mpeg' });
    const url = URL.createObjectURL(blob);
    return { url, chunkTimes, newChunks };
  };

  const play = useCallback(async (text: string, title?: string, artist?: string, coverUrl?: string) => {
    if (!text || !audioRef.current) return;
    
    intentRef.current = 'play';
    setIsLoading(true);
    setIsSpeaking(true);
    setIsPaused(false);
    setCurrentChunkIndex(0);
    preloadRef.current = null; // Clear old preloads

    try {
      const { url, chunkTimes, newChunks } = await processAudioText(text);
      
      if ((intentRef.current as string) === 'stop') {
        setIsLoading(false);
        setIsSpeaking(false);
        return;
      }

      setChunks(newChunks);
      chunkTimesRef.current = chunkTimes;
      
      audioRef.current.src = url;
      audioRef.current.playbackRate = speed;
      
      if ((intentRef.current as string) === 'pause') {
         setIsLoading(false);
         return; // Loaded but paused
      }

      await audioRef.current.play();
      setIsLoading(false);

      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: title || 'Listening Mode',
          artist: artist || 'WebReader',
          album: 'WebReader Audiobook',
          artwork: coverUrl ? [{ src: coverUrl, sizes: '512x512', type: 'image/jpeg' }] : []
        });
      }
    } catch (e: any) {
      setIsLoading(false);
      if (e.name !== 'AbortError') {
        console.error("TTS Preparation Error", e);
        setIsSpeaking(false);
        // Fallback to native TTS for short announcements if network/API fails
        if (text.length < 100 && 'speechSynthesis' in window) {
          const utterance = new SpeechSynthesisUtterance(text);
          window.speechSynthesis.speak(utterance);
        }
      }
    }
  }, [speed]);

  const preload = useCallback(async (text: string, title?: string, artist?: string, coverUrl?: string) => {
    if (!text) return;
    setIsPreloading(true);
    try {
      const { url, chunkTimes, newChunks } = await processAudioText(text);
      preloadRef.current = { url, chunkTimes, chunks: newChunks, title: title || '', artist: artist || '', coverUrl: coverUrl || '' };
    } catch (e) {
      console.error("TTS Preload Error", e);
    } finally {
      setIsPreloading(false);
    }
  }, []);

  const playPreloaded = useCallback(async () => {
    if (!audioRef.current || !preloadRef.current) return false;
    
    intentRef.current = 'play';
    setIsSpeaking(true);
    setIsPaused(false);
    setCurrentChunkIndex(0);

    const { url, chunkTimes, chunks: newChunks, title, artist, coverUrl } = preloadRef.current;
    setChunks(newChunks);
    chunkTimesRef.current = chunkTimes;
    
    audioRef.current.src = url;
    audioRef.current.playbackRate = speed;
    
    if ((intentRef.current as string) === 'pause') return true;

    try {
      await audioRef.current.play();
    } catch (e: any) {
      if (e.name !== 'AbortError') setIsSpeaking(false);
    }

    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: title || 'Listening Mode',
        artist: artist || 'WebReader',
        album: 'WebReader Audiobook',
        artwork: coverUrl ? [{ src: coverUrl, sizes: '512x512', type: 'image/jpeg' }] : []
      });
    }

    // Clear preload
    preloadRef.current = null;
    return true;
  }, [speed]);

  const pause = useCallback(() => {
    intentRef.current = 'pause';
    setIsPaused(true);
    if (audioRef.current) {
      audioRef.current.pause();
    }
  }, []);

  const resume = useCallback(() => {
    intentRef.current = 'play';
    setIsPaused(false);
    if (audioRef.current) {
      audioRef.current.play().catch((e: any) => {
        if (e.name !== 'AbortError') setIsSpeaking(false);
      });
    }
  }, []);

  const stop = useCallback(() => {
    intentRef.current = 'stop';
    if (audioRef.current) {
      audioRef.current.pause();
      // Remove src='' reset as it can cause DOM exceptions and interrupt subsequent plays
    }
    setIsSpeaking(false);
    setIsPaused(false);
    setIsLoading(false);
    setCurrentChunkIndex(0);
  }, []);

  const skipForward = useCallback(() => {
    if (!audioRef.current || chunkTimesRef.current.length === 0) return;
    const times = chunkTimesRef.current;
    const currentTime = audioRef.current.currentTime;
    
    let current = 0;
    for (let i = 0; i < times.length; i++) {
      if (currentTime >= times[i].start && currentTime < times[i].end) {
        current = i;
        break;
      }
    }

    if (current < times.length - 1) {
      audioRef.current.currentTime = times[current + 1].start;
    } else {
       // Skip to end to trigger onEnded
       audioRef.current.currentTime = times[times.length - 1].end;
    }
  }, []);

  const skipBackward = useCallback(() => {
    if (!audioRef.current || chunkTimesRef.current.length === 0) return;
    const times = chunkTimesRef.current;
    const currentTime = audioRef.current.currentTime;
    
    let current = 0;
    for (let i = 0; i < times.length; i++) {
      if (currentTime >= times[i].start && currentTime <= times[i].end) {
        current = i;
        break;
      }
    }

    if (currentTime > times[current].start + 2 || current === 0) {
      audioRef.current.currentTime = times[current].start;
    } else {
      audioRef.current.currentTime = times[current - 1].start;
    }
  }, []);

  const seekToChunk = useCallback((index: number) => {
    if (!audioRef.current || chunkTimesRef.current.length === 0) return;
    const times = chunkTimesRef.current;
    if (index >= 0 && index < times.length) {
      audioRef.current.currentTime = times[index].start;
      setCurrentChunkIndex(index);
    }
  }, []);

  return {
    play,
    preload,
    playPreloaded,
    pause,
    resume,
    stop,
    skipForward,
    skipBackward,
    seekToChunk,
    isSpeaking,
    isPaused,
    isLoading,
    isPreloading,
    hasPreload: !!preloadRef.current,
    chunks,
    currentChunkIndex,
    speed,
    setSpeed
  };
}
