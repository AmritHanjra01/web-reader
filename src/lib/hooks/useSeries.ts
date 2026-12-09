import { useState, useEffect } from 'react';

export interface Series {
  id: string;
  name: string;
  items: string[];
}

export function useSeries() {
  const [seriesList, setSeriesList] = useState<Series[]>([]);

  useEffect(() => {
    try {
      const data = localStorage.getItem('web-reader-series');
      if (data) {
        setSeriesList(JSON.parse(data));
      }
    } catch (e) {
      console.error('Failed to parse series data', e);
    }
  }, []);

  const saveSeries = (newList: Series[]) => {
    setSeriesList(newList);
    localStorage.setItem('web-reader-series', JSON.stringify(newList));
  };

  const createSeries = (name: string) => {
    const newSeries: Series = {
      id: Date.now().toString(),
      name,
      items: [],
    };
    saveSeries([...seriesList, newSeries]);
  };

  const deleteSeries = (id: string) => {
    saveSeries(seriesList.filter(s => s.id !== id));
  };

  const addBookToSeries = (id: string, novelUrl: string) => {
    const updated = seriesList.map(s => {
      if (s.id === id && !s.items.includes(novelUrl)) {
        return { ...s, items: [...s.items, novelUrl] };
      }
      return s;
    });
    saveSeries(updated);
  };

  const removeBookFromSeries = (id: string, novelUrl: string) => {
    const updated = seriesList.map(s => {
      if (s.id === id) {
        return { ...s, items: s.items.filter(url => url !== novelUrl) };
      }
      return s;
    });
    saveSeries(updated);
  };

  const reorderSeries = (id: string, novelUrl: string, direction: 'up' | 'down') => {
    const updated = seriesList.map(s => {
      if (s.id === id) {
        const idx = s.items.indexOf(novelUrl);
        if (idx === -1) return s;
        if (direction === 'up' && idx > 0) {
          const newItems = [...s.items];
          [newItems[idx - 1], newItems[idx]] = [newItems[idx], newItems[idx - 1]];
          return { ...s, items: newItems };
        } else if (direction === 'down' && idx < s.items.length - 1) {
          const newItems = [...s.items];
          [newItems[idx + 1], newItems[idx]] = [newItems[idx], newItems[idx + 1]];
          return { ...s, items: newItems };
        }
      }
      return s;
    });
    saveSeries(updated);
  };

  return {
    seriesList,
    createSeries,
    deleteSeries,
    addBookToSeries,
    removeBookFromSeries,
    reorderSeries,
  };
}
