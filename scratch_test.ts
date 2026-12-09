import { sourceManager } from './src/lib/sourceManager';
import { getAllSources } from './src/lib/sourceList';

async function test() {
  const sources = getAllSources();
  for (const s of sources) {
    console.log(`Testing source: ${s.name} (${s.id})`);
    const scraper = sourceManager(s.id);
    if (!scraper) {
      console.log(`  Scraper not found!`);
      continue;
    }
    try {
      const pop = await scraper.popularNovels(1);
      if (!pop.novels || pop.novels.length === 0) {
        console.log(`  No popular novels found.`);
        continue;
      }
      const novelItem = pop.novels[0];
      console.log(`  Novel found: ${novelItem.novelName}`);
      
      const novelData = await scraper.parseNovelAndChapters(novelItem.novelUrl);
      if (!novelData.chapters || novelData.chapters.length === 0) {
        console.log(`  [FAIL] No chapters found! URL: ${novelItem.novelUrl}`);
      } else {
        console.log(`  [SUCCESS] Found ${novelData.chapters.length} chapters.`);
      }
    } catch (e: any) {
      console.log(`  [ERROR] ${e.message}`);
    }
  }
}

test();
