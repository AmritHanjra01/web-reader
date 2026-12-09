export interface SourceNovelItem {
  sourceId: number;
  novelUrl: string;
  novelName: string;
  novelCover?: string;
  latestChapter?: string;
}

export interface SourceChapterItem {
  chapterName: string;
  releaseDate?: string | null;
  chapterUrl: string;
}

export interface SourceNovel {
  sourceId: number;
  sourceName: string;
  url: string;
  novelUrl: string;
  novelName?: string;
  novelCover?: string;
  summary?: string;
  author?: string;
  genre?: string;
  status?: string;
  chapters?: SourceChapterItem[];
}

export interface SourceChapter {
  sourceId: number;
  novelUrl: string;
  chapterUrl: string;
  chapterName: string;
  chapterText: string;
}

export interface PopularNovelsResponse {
  novels: SourceNovelItem[];
}

export interface SourceOptions {
  showLatestNovels?: boolean;
}

export interface Scraper {
  popularNovels: (
    pageNo: number,
    options?: SourceOptions,
  ) => Promise<PopularNovelsResponse>;
  parseNovelAndChapters: (novelUrl: string) => Promise<SourceNovel>;
  parseChapter: (
    novelUrl: string,
    chapterUrl: string,
  ) => Promise<SourceChapter>;
  searchNovels: (searchTerm: string) => Promise<SourceNovelItem[]>;
}
