import { Scraper } from './sources/types';

import LightNovelReaderScraper from './sources/en/LightNovelReader';
import NovelFullMeScraper from './sources/en/NovelFullMe';
import NovelOnlineScraper from './sources/en/NovelOnline';
import allnovelfullScraper from './sources/en/allnovelfull';
import bestlightnovelScraper from './sources/en/bestlightnovel';
import comrademaoScraper from './sources/en/comrademao';
import divinedaolibraryScraper from './sources/en/divinedaolibrary';
import foxaholicScraper from './sources/en/foxaholic';
import freenovelupdatesScraper from './sources/en/freenovelupdates';
import freewebnovelScraper from './sources/en/freewebnovel';
import icantreadjapaneseScraper from './sources/en/icantreadjapanese';
import lightnovelfullScraper from './sources/en/lightnovelfull';
import lightnovelpubScraper from './sources/en/lightnovelpub';
import lightnovelupdatesScraper from './sources/en/lightnovelupdates';
import mtlreaderScraper from './sources/en/mtlreader';
import mylovenovelScraper from './sources/en/mylovenovel';
import nitroscansScraper from './sources/en/nitroscans';
import novelbinScraper from './sources/en/novelbin';
import novelforestScraper from './sources/en/novelforest';
import novelfulldotnetScraper from './sources/en/novelfulldotnet';
import novelhallScraper from './sources/en/novelhall';
import novelonlinefullScraper from './sources/en/novelonlinefull';
import novelpubScraper from './sources/en/novelpub';
import noveltop1Scraper from './sources/en/noveltop1';
import novelupdatesScraper from './sources/en/novelupdates';
import novelupdatesccScraper from './sources/en/novelupdatescc';
import pawreadScraper from './sources/en/pawread';
import rainofsnowScraper from './sources/en/rainofsnow';
import ranobesScraper from './sources/en/ranobes';
import readlightnovelScraper from './sources/en/readlightnovel';
import readnovelfullScraper from './sources/en/readnovelfull';
import reaperscansScraper from './sources/en/reaperscans';
import scribblehubScraper from './sources/en/scribblehub';
import travistranslationsScraper from './sources/en/travistranslations';
import wlnupdatesScraper from './sources/en/wlnupdates';
import wuxiablogScraper from './sources/en/wuxiablog';
import wuxiacityScraper from './sources/en/wuxiacity';
import RoyalRoadScraper from './sources/en/royalroad';

export const sourceManager = (sourceId: number): Scraper | undefined => {
  const scrapers: Record<number, any> = {
    114: LightNovelReaderScraper,
    97: NovelFullMeScraper,
    163: NovelOnlineScraper,
    108: allnovelfullScraper,
    95: bestlightnovelScraper,
    27: comrademaoScraper,
    70: divinedaolibraryScraper,
    22: foxaholicScraper,
    112: freenovelupdatesScraper,
    13: freewebnovelScraper,
    170: icantreadjapaneseScraper,
    98: lightnovelfullScraper,
    15: lightnovelpubScraper,
    72: lightnovelupdatesScraper,
    82: mtlreaderScraper,
    83: mylovenovelScraper,
    90: nitroscansScraper,
    3: novelbinScraper,
    92: novelforestScraper,
    120: novelfulldotnetScraper,
    6: novelhallScraper,
    71: novelonlinefullScraper,
    94: novelpubScraper,
    128: noveltop1Scraper,
    50: novelupdatesScraper,
    1080: novelupdatesccScraper,
    147: pawreadScraper,
    78: rainofsnowScraper,
    51: ranobesScraper,
    2: readlightnovelScraper,
    4: readnovelfullScraper,
    67: reaperscansScraper,
    35: scribblehubScraper,
    76: travistranslationsScraper,
    62: wlnupdatesScraper,
    48: wuxiablogScraper,
    49: wuxiacityScraper,
    34: RoyalRoadScraper,
  };
  return scrapers[sourceId];
};


