import JSZip from 'jszip';
import { SourceNovelItem, SourceNovel, SourceChapter, SourceChapterItem } from './sources/types';

const DB_NAME = 'WebReaderEPUBs';
const DB_VERSION = 1;
const STORE_NAME = 'epubs';

function getDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    
    request.onupgradeneeded = (e: IDBVersionChangeEvent) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME); // Keys will be the filename
      }
    };
  });
}

export async function saveEpub(fileName: string, data: ArrayBuffer): Promise<void> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.put(data, fileName);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
}

export async function getEpub(fileName: string): Promise<ArrayBuffer | null> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(fileName);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result || null);
  });
}

export async function deleteEpub(fileName: string): Promise<void> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.delete(fileName);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
}

export async function listEpubs(): Promise<string[]> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAllKeys();
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve((request.result as string[]) || []);
  });
}

// ---- Parsing Logic ----

async function parseEpubMetadata(fileName: string, arrayBuffer: ArrayBuffer): Promise<{ title: string, coverUrl: string }> {
  try {
    const zip = await JSZip.loadAsync(arrayBuffer);
    
    const containerFile = zip.file('META-INF/container.xml');
    if (!containerFile) return { title: fileName.replace('.epub', ''), coverUrl: '' };
    
    const containerXml = await containerFile.async('string');
    const parser = new DOMParser();
    const containerDoc = parser.parseFromString(containerXml, 'text/xml');
    const opfPath = containerDoc.getElementsByTagName('rootfile')[0]?.getAttribute('full-path');
    
    if (!opfPath) return { title: fileName.replace('.epub', ''), coverUrl: '' };
    
    const opfDir = opfPath.includes('/') ? opfPath.substring(0, opfPath.lastIndexOf('/')) : '.';
    const opfFile = zip.file(opfPath);
    if (!opfFile) return { title: fileName.replace('.epub', ''), coverUrl: '' };
    
    const opfXml = await opfFile.async('string');
    const opfDoc = parser.parseFromString(opfXml, 'text/xml');
    
    const titleElements = opfDoc.getElementsByTagNameNS('*', 'title');
    const title = titleElements.length > 0 ? titleElements[0].textContent || fileName.replace('.epub', '') : fileName.replace('.epub', '');
    
    let coverUrl = '';
    const metaElements = Array.from(opfDoc.getElementsByTagNameNS('*', 'meta'));
    const coverMeta = metaElements.find(m => m.getAttribute('name') === 'cover');
    
    if (coverMeta) {
      const coverId = coverMeta.getAttribute('content');
      const itemElements = Array.from(opfDoc.getElementsByTagNameNS('*', 'item'));
      const coverItem = itemElements.find(item => item.getAttribute('id') === coverId);
      
      if (coverItem) {
        const coverHref = coverItem.getAttribute('href');
        if (coverHref) {
          const coverFilePath = opfDir === '.' ? coverHref : `${opfDir}/${coverHref}`;
          const coverFileEntry = zip.file(coverFilePath);
          if (coverFileEntry) {
            const ext = coverFilePath.split('.').pop() || 'jpeg';
            const base64 = await coverFileEntry.async('base64');
            coverUrl = `data:image/${ext};base64,${base64}`;
          }
        }
      }
    }
    
    return { title, coverUrl };
  } catch (e) {
    console.error('Error parsing metadata for', fileName, e);
    return { title: fileName.replace('.epub', ''), coverUrl: '' };
  }
}

export async function getPopularEpubs(): Promise<SourceNovelItem[]> {
  const fileNames = await listEpubs();
  const novels: SourceNovelItem[] = [];
  
  for (const fileName of fileNames) {
    const data = await getEpub(fileName);
    if (data) {
      const meta = await parseEpubMetadata(fileName, data);
      novels.push({
        sourceId: 999,
        novelUrl: fileName,
        novelName: meta.title,
        novelCover: meta.coverUrl,
      });
    }
  }
  
  return novels;
}

export async function parseNovelDetails(novelUrl: string): Promise<SourceNovel> {
  const data = await getEpub(novelUrl);
  if (!data) throw new Error('EPUB not found in local storage');
  
  const zip = await JSZip.loadAsync(data);
  const containerFile = zip.file('META-INF/container.xml');
  if (!containerFile) throw new Error('Invalid EPUB: no META-INF/container.xml');
  
  const containerXml = await containerFile.async('string');
  const parser = new DOMParser();
  const containerDoc = parser.parseFromString(containerXml, 'text/xml');
  const opfPath = containerDoc.getElementsByTagName('rootfile')[0]?.getAttribute('full-path');
  if (!opfPath) throw new Error('Invalid EPUB: no OPF file found');
  
  const opfDir = opfPath.includes('/') ? opfPath.substring(0, opfPath.lastIndexOf('/')) : '.';
  const opfFile = zip.file(opfPath);
  if (!opfFile) throw new Error(`Invalid EPUB: OPF file ${opfPath} not found`);
  
  const opfXml = await opfFile.async('string');
  const opfDoc = parser.parseFromString(opfXml, 'text/xml');
  
  const titleElements = opfDoc.getElementsByTagNameNS('*', 'title');
  const title = titleElements.length > 0 ? titleElements[0].textContent || novelUrl.replace('.epub', '') : novelUrl.replace('.epub', '');
  
  const creatorElements = opfDoc.getElementsByTagNameNS('*', 'creator');
  const author = creatorElements.length > 0 ? creatorElements[0].textContent || 'Unknown' : 'Unknown';
  
  const descElements = opfDoc.getElementsByTagNameNS('*', 'description');
  const summary = descElements.length > 0 ? descElements[0].textContent || '' : '';
  
  // Cover
  let coverUrl = '';
  const metaElements = Array.from(opfDoc.getElementsByTagNameNS('*', 'meta'));
  const coverMeta = metaElements.find(m => m.getAttribute('name') === 'cover');
  if (coverMeta) {
    const coverId = coverMeta.getAttribute('content');
    const itemElements = Array.from(opfDoc.getElementsByTagNameNS('*', 'item'));
    const coverItem = itemElements.find(item => item.getAttribute('id') === coverId);
    if (coverItem) {
      const coverHref = coverItem.getAttribute('href');
      if (coverHref) {
        const coverFilePath = opfDir === '.' ? coverHref : `${opfDir}/${coverHref}`;
        const coverFileEntry = zip.file(coverFilePath);
        if (coverFileEntry) {
          const ext = coverFilePath.split('.').pop() || 'jpeg';
          const base64 = await coverFileEntry.async('base64');
          coverUrl = `data:image/${ext};base64,${base64}`;
        }
      }
    }
  }

  // Chapters
  const chapters: SourceChapterItem[] = [];
  const manifest: Record<string, string> = {};
  
  Array.from(opfDoc.getElementsByTagNameNS('*', 'item')).forEach(item => {
    const id = item.getAttribute('id');
    const href = item.getAttribute('href');
    if (id && href) manifest[id] = href;
  });
  
  const tocMap: Record<string, string> = {};
  const ncxItem = Array.from(opfDoc.getElementsByTagNameNS('*', 'item')).find(item => item.getAttribute('media-type') === 'application/x-dtbncx+xml');
  if (ncxItem) {
    const ncxHref = ncxItem.getAttribute('href');
    if (ncxHref) {
      const ncxPath = opfDir === '.' ? ncxHref : `${opfDir}/${ncxHref}`;
      const ncxFile = zip.file(ncxPath);
      if (ncxFile) {
        const ncxXml = await ncxFile.async('string');
        const ncxDoc = parser.parseFromString(ncxXml, 'text/xml');
        Array.from(ncxDoc.getElementsByTagNameNS('*', 'navPoint')).forEach(navPoint => {
          const navLabelNode = navPoint.getElementsByTagNameNS('*', 'navLabel')[0];
          const textNode = navLabelNode?.getElementsByTagNameNS('*', 'text')[0];
          const contentNode = navPoint.getElementsByTagNameNS('*', 'content')[0];
          
          if (textNode && contentNode) {
            let src = contentNode.getAttribute('src');
            const label = textNode.textContent;
            if (src && label) {
              src = src.split('#')[0];
              tocMap[src] = label.trim();
            }
          }
        });
      }
    }
  }
  
  let chapterIndex = 1;
  Array.from(opfDoc.getElementsByTagNameNS('*', 'itemref')).forEach(itemref => {
    const idref = itemref.getAttribute('idref');
    if (idref && manifest[idref]) {
      const href = manifest[idref];
      const chapterPath = opfDir === '.' ? href : `${opfDir}/${href}`;
      const titleFromToc = tocMap[href] || tocMap[chapterPath];
      chapters.push({
        chapterName: titleFromToc || `Chapter ${chapterIndex}`,
        chapterUrl: chapterPath,
      });
      chapterIndex++;
    }
  });
  
  return {
    sourceId: 999,
    sourceName: 'Local EPUBs',
    url: novelUrl,
    novelUrl: novelUrl,
    novelName: title,
    author,
    summary,
    novelCover: coverUrl,
    chapters
  };
}

export async function parseEpubChapter(novelUrl: string, chapterUrl: string): Promise<SourceChapter> {
  const data = await getEpub(novelUrl);
  if (!data) throw new Error('EPUB not found in local storage');
  
  const zip = await JSZip.loadAsync(data);
  const chapterFile = zip.file(chapterUrl);
  if (!chapterFile) throw new Error(`Chapter file ${chapterUrl} not found`);
  
  const html = await chapterFile.async('string');
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  
  const chapterDir = chapterUrl.includes('/') ? chapterUrl.substring(0, chapterUrl.lastIndexOf('/')) : '.';
  
  // Replace images
  const images = doc.querySelectorAll('img, image');
  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    let src = img.getAttribute('src') || img.getAttribute('xlink:href');
    if (src && !src.startsWith('http') && !src.startsWith('data:')) {
      src = decodeURIComponent(src);
      // Normalize path
      const parts = chapterDir === '.' ? src.split('/') : `${chapterDir}/${src}`.split('/');
      const resolvedParts: string[] = [];
      for (const p of parts) {
        if (p === '..') resolvedParts.pop();
        else if (p !== '.' && p !== '') resolvedParts.push(p);
      }
      const imagePath = resolvedParts.join('/');
      
      const imgFile = zip.file(imagePath);
      if (imgFile) {
        const ext = imagePath.split('.').pop() || 'jpeg';
        const base64 = await imgFile.async('base64');
        const dataUrl = `data:image/${ext};base64,${base64}`;
        if (img.tagName.toLowerCase() === 'image') {
          img.setAttribute('xlink:href', dataUrl);
        } else {
          img.setAttribute('src', dataUrl);
        }
      }
    }
  }
  
  const content = doc.body ? doc.body.innerHTML : doc.documentElement.innerHTML;
  
  return {
    sourceId: 999,
    novelUrl,
    chapterUrl,
    chapterName: '',
    chapterText: content
  };
}
