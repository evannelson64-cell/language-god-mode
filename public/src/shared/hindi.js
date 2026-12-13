// Shared, dependency-free vocabulary. This module is imported by both the
// Node server and the static GitHub Pages build, so labels never drift.

export const LANGUAGES = {
  hi: {
    name: 'Hindi',
    script: 'Devanagari',
    greeting: 'नमस्ते',
  },
  es: { name: 'Spanish', script: 'Latin', greeting: 'hola' },
  fr: { name: 'French', script: 'Latin', greeting: 'bonjour' },
};

// [Devanagari, Latin pronunciation]
const WORDS = {
  // food
  apple: ['सेब', 'seb'],
  banana: ['केला', 'kela'],
  lemon: ['नींबू', 'nimbu'],
  lime: ['हरा नींबू', 'hara nimbu'],
  cake: ['केक', 'kek'],
  avocado: ['एवोकाडो', 'avokado'],
  kiwi: ['कीवी', 'kivi'],
  onion: ['प्याज़', 'pyaz'],
  pear: ['नाशपाती', 'nashpati'],
  pomegranate: ['अनार', 'anar'],
  potato: ['आलू', 'alu'],
  ginger: ['अदरक', 'adrak'],
  bread: ['रोटी', 'roti'],
  cheese: ['पनीर', 'panir'],
  tomato: ['टमाटर', 'tamatar'],
  carrot: ['गाजर', 'gajar'],
  orange: ['संतरा', 'santara'],
  grape: ['अंगूर', 'angoor'],
  strawberry: ['स्ट्रॉबेरी', 'stroberi'],
  watermelon: ['तरबूज', 'tarbuj'],
  mango: ['आम', 'aam'],
  coconut: ['नारियल', 'nariyal'],
  egg: ['अंडा', 'anda'],
  milk: ['दूध', 'doodh'],
  water: ['पानी', 'pani'],
  coffee: ['कॉफ़ी', 'kofi'],
  tea: ['चाय', 'chai'],
  rice: ['चावल', 'chawal'],
  fish: ['मछली', 'machhli'],
  meat: ['मांस', 'mans'],
  sugar: ['चीनी', 'cheeni'],
  salt: ['नमक', 'namak'],
  honey: ['शहद', 'shahad'],
  fruit: ['फल', 'phal'],
  vegetable: ['सब्ज़ी', 'sabzi'],
  food: ['खाना', 'khana'],

  // furniture and household
  table: ['मेज़', 'mez'],
  chair: ['कुर्सी', 'kursi'],
  desk: ['डेस्क', 'desk'],
  sofa: ['सोफ़ा', 'sofa'],
  couch: ['सोफ़ा', 'sofa'],
  bed: ['बिस्तर', 'bistar'],
  pillow: ['तकिया', 'takiya'],
  blanket: ['कंबल', 'kambal'],
  lamp: ['दीया', 'diya'],
  light: ['रोशनी', 'roshni'],
  candle: ['मोमबत्ती', 'mombatti'],
  clock: ['घड़ी', 'ghadi'],
  mirror: ['आईना', 'aaina'],
  shelf: ['ताक', 'taak'],
  cabinet: ['अलमारी', 'almari'],
  drawer: ['दराज़', 'daraz'],
  rug: ['गलीचा', 'galicha'],
  carpet: ['कालीन', 'kaleen'],
  curtain: ['पर्दा', 'parda'],
  door: ['दरवाज़ा', 'darwaza'],
  window: ['खिड़की', 'khirki'],
  wall: ['दीवार', 'deewar'],
  floor: ['फ़र्श', 'farsh'],
  ceiling: ['छत', 'chhat'],
  stairs: ['सीढ़ियाँ', 'seedhiyan'],
  fireplace: ['चिमनी', 'chimney'],
  television: ['टेलीविज़न', 'television'],
  tv: ['टीवी', 'tv'],
  computer: ['कंप्यूटर', 'computer'],
  phone: ['फ़ोन', 'phone'],
  book: ['किताब', 'kitab'],
  notebook: ['कॉपी', 'copy'],
  pen: ['कलम', 'kalam'],
  pencil: ['पेंसिल', 'pencil'],
  paper: ['कागज़', 'kagaz'],
  bag: ['बैग', 'bag'],
  basket: ['टोकरी', 'tokri'],
  box: ['डिब्बा', 'dibba'],
  bottle: ['बोतल', 'botal'],
  cup: ['कप', 'cup'],
  mug: ['मग', 'mug'],
  glass: ['गिलास', 'gilas'],
  plate: ['थाली', 'thali'],
  bowl: ['कटोरा', 'katora'],
  spoon: ['चम्मच', 'chammach'],
  fork: ['कांटा', 'kanta'],
  knife: ['चाकू', 'chaku'],
  pot: ['हांडी', 'handi'],
  pan: ['तवा', 'tawa'],
  kettle: ['केतली', 'ketli'],
  toaster: ['टोस्टर', 'toaster'],
  oven: ['ओवन', 'oven'],
  stove: ['चूल्हा', 'chulha'],
  fridge: ['फ़्रिज', 'fridge'],
  refrigerator: ['फ़्रिज', 'fridge'],
  sink: ['सिंक', 'sink'],
  shower: ['शावर', 'shower'],
  bathtub: ['टब', 'tub'],
  toilet: ['शौचालय', 'shochalay'],
  towel: ['तौलिया', 'tauliya'],
  soap: ['साबुन', 'sabun'],
  brush: ['ब्रश', 'brush'],
  toothbrush: ['टूथब्रश', 'toothbrush'],
  toothpaste: ['टूथपेस्ट', 'toothpaste'],
  trash: ['कचरा', 'kachra'],
  bin: ['डिब्बा', 'dibba'],

  // nature, street, play
  flower: ['फूल', 'phool'],
  plant: ['पौधा', 'paudha'],
  tree: ['पेड़', 'ped'],
  grass: ['घास', 'ghas'],
  rock: ['पत्थर', 'patthar'],
  fountain: ['फ़व्वारा', 'fawwara'],
  bench: ['बेंच', 'bench'],
  fence: ['बाड़', 'baad'],
  gate: ['फाटक', 'phatak'],
  path: ['रास्ता', 'raasta'],
  bridge: ['पुल', 'pul'],
  car: ['कार', 'car'],
  bicycle: ['साइकिल', 'cycle'],
  boat: ['नाव', 'naav'],
  ball: ['गेंद', 'gend'],
  toy: ['खिलौना', 'khilona'],
  doll: ['गुड़िया', 'gudiya'],
  robot: ['रोबोट', 'robot'],
  guitar: ['गिटार', 'guitar'],
  piano: ['पियानो', 'piano'],
  drum: ['ढोल', 'dhol'],

  // animals
  dog: ['कुत्ता', 'kutta'],
  cat: ['बिल्ली', 'billi'],
  bird: ['पक्षी', 'pakshi'],
  monkey: ['बंदर', 'bandar'],
  elephant: ['हाथी', 'hathi'],
  lion: ['शेर', 'sher'],
  tiger: ['बाघ', 'bagh'],
  bear: ['भालू', 'bhalu'],
  giraffe: ['जिराफ़', 'giraffe'],
  zebra: ['ज़ेबरा', 'zebra'],
  horse: ['घोड़ा', 'ghoda'],
  cow: ['गाय', 'gaay'],
  sheep: ['भेड़', 'bhed'],
  goat: ['बकरी', 'bakri'],
  pig: ['सूअर', 'suar'],
  rabbit: ['खरगोश', 'khargosh'],
  duck: ['बत्तख', 'battakh'],
  chicken: ['मुर्गी', 'murgi'],
  penguin: ['पेंगुइन', 'penguin'],
  panda: ['पांडा', 'panda'],
  kangaroo: ['कंगारू', 'kangaroo'],
  crocodile: ['मगरमच्छ', 'magarmachh'],
  snake: ['सांप', 'saanp'],
  frog: ['मेंढक', 'mendhak'],
  owl: ['उल्लू', 'ullu'],
  fox: ['लोमड़ी', 'lomdi'],
  wolf: ['भेड़िया', 'bhediya'],
  deer: ['हिरण', 'hiran'],
  turtle: ['कछुआ', 'kachhua'],
  animal: ['जानवर', 'jaanwar'],

  // mansion and rooms
  throne: ['सिंहासन', 'sinhansan'],
  chandelier: ['झाड़फ़ानूस', 'jhadphanus'],
  painting: ['चित्र', 'chitra'],
  statue: ['मूर्ति', 'murti'],
  vase: ['फूलदान', 'phooldan'],
  armor: ['कवच', 'kavach'],
  crown: ['ताज', 'taj'],
  treasure: ['खज़ाना', 'khazana'],
  gold: ['सोना', 'sona'],
  house: ['घर', 'ghar'],
  kitchen: ['रसोई', 'rasoi'],
  bedroom: ['शयनकक्ष', 'shayankaksh'],
  bathroom: ['स्नानघर', 'snanghar'],
  mansion: ['हवेली', 'haveli'],
  zoo: ['चिड़ियाघर', 'chidiyaghar'],
  garden: ['बगीचा', 'bagicha'],
  object: ['वस्तु', 'vastu'],
};

const SPECIAL = {
  apple: { word: 'सेब', roman: 'seb', sentence: 'मुझे एक सेब चाहिए।', gloss: 'I want an apple.' },
  table: { word: 'मेज़', roman: 'mez', sentence: 'किताब मेज़ पर है।', gloss: 'The book is on the table.' },
  chair: { word: 'कुर्सी', roman: 'kursi', sentence: 'कुर्सी मेज़ के पास है।', gloss: 'The chair is next to the table.' },
  banana: { word: 'केला', roman: 'kela', sentence: 'बंदर केला खाता है।', gloss: 'The monkey eats a banana.' },
  lemon: { word: 'नींबू', roman: 'nimbu', sentence: 'नींबू खट्टा है।', gloss: 'The lemon is sour.' },
  cake: { word: 'केक', roman: 'kek', sentence: 'यह केक मीठा है।', gloss: 'This cake is sweet.' },
  avocado: { word: 'एवोकाडो', roman: 'avokado', sentence: 'एवोकाडो हरा है।', gloss: 'The avocado is green.' },
  onion: { word: 'प्याज़', roman: 'pyaz', sentence: 'प्याज़ तेज़ है।', gloss: 'The onion is sharp.' },
  book: { word: 'किताब', roman: 'kitab', sentence: 'किताब मेज़ पर रखो।', gloss: 'Put the book on the table.' },
  water: { word: 'पानी', roman: 'pani', sentence: 'मुझे पानी दो।', gloss: 'Give me water.' },
  door: { word: 'दरवाज़ा', roman: 'darwaza', sentence: 'दरवाज़ा बंद करो।', gloss: 'Close the door.' },
  window: { word: 'खिड़की', roman: 'khirki', sentence: 'खिड़की खुली है।', gloss: 'The window is open.' },
  flower: { word: 'फूल', roman: 'phool', sentence: 'फूल सुंदर है।', gloss: 'The flower is beautiful.' },
  house: { word: 'घर', roman: 'ghar', sentence: 'यह मेरा घर है।', gloss: 'This is my house.' },
  lamp: { word: 'दीया', roman: 'diya', sentence: 'दीया जल रहा है।', gloss: 'The lamp is burning.' },
};

const HI = {};
for (const [english, [word, roman]] of Object.entries(WORDS)) {
  HI[english] = {
    word,
    roman,
    sentence: `यह ${word} है।`,
    gloss: `This is the ${english}.`,
  };
}
Object.assign(HI, SPECIAL);

export { HI };

export function normalizeQuery(query) {
  return String(query || '')
    .toLowerCase()
    .replace(/^(a|an|the|some)\s+/, '')
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Rough English -> Devanagari transliteration for nouns that are not in the
// offline dictionary. Loanwords are normal in Hindi, so this keeps every
// placed object labelled in both scripts even without an LLM.
const VOWELS = { a: 'अ', e: 'ए', i: 'इ', o: 'ओ', u: 'उ' };
const MATRAS = { a: 'ा', e: 'े', i: 'ि', o: 'ो', u: 'ु' };
const CONSONANTS = {
  b: 'ब', c: 'क', d: 'द', f: 'फ़', g: 'ग', h: 'ह', j: 'ज', k: 'क', l: 'ल',
  m: 'म', n: 'न', p: 'प', q: 'क़', r: 'र', s: 'स', t: 'त', v: 'व', w: 'व',
  x: 'क्स', y: 'य', z: 'ज़',
};
const DIGRAPHS = {
  ch: 'च', sh: 'श', th: 'थ', ph: 'फ', kh: 'ख', gh: 'घ', dh: 'ध', bh: 'भ',
  jh: 'झ', tr: 'ट्र', dr: 'ड्र', pr: 'प्र', br: 'ब्र', kr: 'क्र', gr: 'ग्र',
  fr: 'फ़्र', fl: 'फ़्ल', cl: 'क्ल', bl: 'ब्ल', pl: 'प्ल', sl: 'स्ल', sm: 'स्म',
  sn: 'स्न', sw: 'स्व', st: 'स्ट', sp: 'स्प', sk: 'स्क', qu: 'क्व',
};

export function transliterate(text) {
  const ascii = String(text || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!ascii) return '';
  const parts = [];
  for (let i = 0; i < ascii.length;) {
    const three = ascii.slice(i, i + 3);
    const two = ascii.slice(i, i + 2);
    if (DIGRAPHS[three] && /^[^aeiou]/.test(three[2])) {
      parts.push({ type: 'consonant', value: DIGRAPHS[three] });
      i += 3;
    } else if (DIGRAPHS[two]) {
      parts.push({ type: 'consonant', value: DIGRAPHS[two] });
      i += 2;
    } else if (CONSONANTS[ascii[i]]) {
      parts.push({ type: 'consonant', value: CONSONANTS[ascii[i]] });
      i += 1;
    } else if (VOWELS[ascii[i]]) {
      parts.push({ type: 'vowel', value: ascii[i] });
      i += 1;
    } else {
      i += 1;
    }
  }

  let out = '';
  let previous = null;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part.type === 'consonant') {
      if (previous?.type === 'consonant') out += '्';
      out += part.value;
      const next = parts[i + 1];
      if (next?.type === 'vowel') {
        out += MATRAS[next.value] || '';
        previous = next;
        i += 1;
      } else {
        previous = part;
      }
    } else {
      out += VOWELS[part.value] || '';
      previous = part;
    }
  }
  return out.replace(/्$/, '');
}

export function lookupVocab(language, query) {
  const q = normalizeQuery(query);
  if (language !== 'hi' || !q) return null;

  if (HI[q]) return HI[q];

  const tokens = q.split(' ').filter(Boolean);
  for (const token of tokens.slice().reverse()) {
    if (HI[token]) return HI[token];
    if (token.endsWith('s') && HI[token.slice(0, -1)]) return HI[token.slice(0, -1)];
  }

  const phrase = Object.keys(HI)
    .sort((a, b) => b.length - a.length)
    .find((key) => new RegExp(`(^|\\s)${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`).test(q));
  if (phrase) return HI[phrase];

  const word = transliterate(q);
  if (!word) return null;
  return {
    word,
    roman: q,
    sentence: `यह ${word} है।`,
    gloss: `This is the ${q}.`,
  };
}

export function enrichVocab(op, language) {
  if (!op || op.op !== 'place') return op;
  const known = lookupVocab(language, op.query);
  if (!known) {
    return {
      ...op,
      vocab: op.vocab || { word: '', roman: '', sentence: '', gloss: '' },
    };
  }
  return {
    ...op,
    vocab: {
      word: op.word || op.vocab?.word || known.word,
      roman: op.roman || op.vocab?.roman || known.roman,
      sentence: op.sentence || op.vocab?.sentence || known.sentence,
      gloss: op.gloss || op.vocab?.gloss || known.gloss,
    },
  };
}
