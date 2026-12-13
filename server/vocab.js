// Vocabulary enrichment lives in public/src/shared so the GitHub Pages build
// and the Node server label objects identically.

export {
  LANGUAGES,
  HI,
  normalizeQuery,
  lookupVocab,
  enrichVocab,
  transliterate,
} from '../public/src/shared/hindi.js';
