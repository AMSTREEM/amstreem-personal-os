const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const parserSource = server.slice(
  server.indexOf('function normalizeMadinahArabic(value) {'),
  server.indexOf('function normalizeAlQuranCloud(body, page) {')
);
assert.ok(parserSource.includes('function parseAlQuranTajweed(markup)'), 'Server Tajweed parser must be present');
const context = { module: { exports: {} } };
vm.runInNewContext(parserSource + '\nmodule.exports = { parseAlQuranTajweed, normalizeMadinahArabic };', context);
const { parseAlQuranTajweed, normalizeMadinahArabic } = context.module.exports;

test('Tajweed scanner preserves nested rule tags and normalizes IndoPak letter variants', () => {
  const tokens = parseAlQuranTajweed('[h:1[بِسْمِ]][n[ٱللّٰهُ]][q:3[ق]]');
  assert.deepEqual(Array.from(tokens, token => token.className), ['tj-silent', 'tj-madd-normal', 'tj-qalqalah']);
  assert.equal(tokens.map(token => token.text).join(''), 'بِسْمِٱللّٰهُق');
  assert.equal(normalizeMadinahArabic('\u06CC\u06A9\u06C1'), '\u064A\u0643\u0647');
  const nested = parseAlQuranTajweed('[g[م[m[د]]ّ]]');
  assert.ok(nested.some(token => token.className === 'tj-ghunnah'));
  assert.ok(nested.some(token => token.className === 'tj-madd-necessary'));
  assert.ok(nested.every(token => !/[\[\]]/.test(token.text)));
});

test('All 114 Surahs cover all 6,236 Ayahs and the complete 604-page Madani Mushaf', { timeout: 240000 }, async () => {
  const queue = Array.from({ length: 114 }, (_, index) => index + 1);
  const pageNumbers = new Set();
  const verseKeys = new Set();
  const missingMarkup = [];
  const mismatchedText = [];
  const mismatchSamples = [];
  const uncoloredByBoth = [];
  const mirrorRecoveries = [];
  let totalAyahs = 0;
  let coloredAyahs = 0;
  const normalize = value => normalizeMadinahArabic(String(value || '').replace(/<[^>]+>/g, ''))
    .normalize('NFKC')
    .replace(/[ىٮ]ٰ/g, 'ا')
    .replace(/[\s\u00A0\u0640\u064B-\u065F\u06D6-\u06ED\u061C\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/[ٱأإآٲٳٵٰ]/g, 'ا')
    .replace(/[ىٮ]/g, 'ي')
    .replace(/ئ/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ی/g, 'ي')
    .replace(/ک/g, 'ك');
  const fetchOfficialSurah = async number => {
    const verses = [];
    let page = 1;
    while (page <= 10) {
      const query = '?mushaf=19&words=true&word_fields=code_v2,text_uthmani_tajweed,page_number,char_type_name&fields=verse_key,chapter_id,verse_number,page_number,text_uthmani,text_uthmani_tajweed&page=' + page + '&per_page=50';
      const urls = [
        'https://api.quran.com/api/v4/verses/by_chapter/' + number + query,
        'https://quran.com/api/proxy/content/api/qdc/verses/by_chapter/' + number + query
      ];
      let body = null;
      let lastError;
      for (const url of urls) {
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            const response = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { Accept: 'application/json' } });
            if (!response.ok) throw new Error('HTTP ' + response.status);
            const result = await response.json();
            if (!Array.isArray(result?.verses)) throw new Error('No verse rows');
            body = result;
            break;
          } catch (error) { lastError = error; }
        }
        if (body) break;
      }
      if (!body) throw new Error('Quran.com could not supply Surah ' + number + ' page ' + page + ': ' + (lastError?.message || 'unknown error'));
      verses.push(...body.verses);
      const hasNext = body.pagination?.next_page != null || (body.pagination?.total_pages && page < Number(body.pagination.total_pages));
      if (!hasNext && body.verses.length < 50) break;
      if (!hasNext && !body.pagination?.total_pages && body.verses.length === 50) {
        page += 1;
        continue;
      }
      if (body.pagination?.total_pages && page >= Number(body.pagination.total_pages)) break;
      page += 1;
    }
    return verses;
  };
  const fetchMirrorSurah = async number => {
    const hosts = ['https://api.alquran.cloud/v1', 'https://alquran.api.islamic.network/v1'];
    for (const host of hosts) {
      try {
        const response = await fetch(host + '/surah/' + number + '/quran-tajweed', { signal: AbortSignal.timeout(20000) });
        if (!response.ok) continue;
        const body = await response.json();
        if (body?.code === 200 && Array.isArray(body?.data?.ayahs)) return body.data.ayahs;
      } catch { /* try the next public mirror */ }
    }
    return [];
  };
  const worker = async () => {
    while (queue.length) {
      const number = queue.shift();
      if (!number) return;
      const verses = await fetchOfficialSurah(number);
      const mirrorByAyah = new Map();
      const needsMirror = verses.some(verse => {
        const markup = String(verse.text_uthmani_tajweed || (verse.words || []).map(word => word.text_uthmani_tajweed || '').join(' '));
        return !parseAlQuranTajweed(markup).some(token => token.className);
      });
      if (needsMirror) {
        const mirror = await fetchMirrorSurah(number);
        mirror.forEach(ayah => mirrorByAyah.set(Number(ayah.numberInSurah), String(ayah.text || '')));
      }
      for (let index = 0; index < verses.length; index += 1) {
        const verse = verses[index];
        const verseNumber = Number(verse.verse_number);
        const key = String(verse.verse_key || (number + ':' + verseNumber));
        assert.equal(verseNumber, index + 1, 'Surah ' + number + ' has a missing or out-of-order Ayah at ' + (index + 1));
        assert.ok(!verseKeys.has(key), 'Duplicate Qur’an verse ' + key);
        verseKeys.add(key);
        totalAyahs += 1;
        const page = Number(verse.page_number || (verse.words || []).find(word => word.page_number)?.page_number);
        assert.ok(Number.isInteger(page) && page >= 1 && page <= 604, 'Invalid Madani page number for ' + key + ': ' + page);
        pageNumbers.add(page);
        const markup = String(verse.text_uthmani_tajweed || (verse.words || []).map(word => word.text_uthmani_tajweed || '').join(' '));
        let tokens = parseAlQuranTajweed(markup);
        if (!tokens.length) missingMarkup.push(key);
        const plain = String(verse.text_uthmani || '');
        if (plain && tokens.length && normalize(tokens.map(token => token.text).join('')) !== normalize(plain)) { mismatchedText.push(key); if (mismatchSamples.length < 5) mismatchSamples.push({ key, plain, marked: tokens.map(token => token.text).join('') }); }
        if (tokens.some(token => token.className)) {
          coloredAyahs += 1;
          continue;
        }
        const mirrorMarkup = mirrorByAyah.get(verseNumber) || '';
        const mirrorTokens = parseAlQuranTajweed(mirrorMarkup);
        if (mirrorTokens.some(token => token.className) && (!plain || normalize(mirrorTokens.map(token => token.text).join('')) === normalize(plain))) {
          mirrorRecoveries.push(key);
          coloredAyahs += 1;
        } else {
          uncoloredByBoth.push(key);
        }
      }
    }
  };
  await Promise.all(Array.from({ length: 3 }, () => worker()));
  console.info('Tajweed text mismatch samples:', JSON.stringify(mismatchSamples));
  const missingPages = Array.from({ length: 604 }, (_, index) => index + 1).filter(page => !pageNumbers.has(page));
  assert.equal(totalAyahs, 6236, 'The audit must cover every Qur’an Ayah');
  assert.equal(verseKeys.size, 6236, 'Every Ayah must appear exactly once');
  assert.equal(pageNumbers.size, 604, 'Every Madani page must contain mapped verses');
  assert.deepEqual(missingPages, [], 'Every one of the 604 page numbers must be covered');
  assert.deepEqual(missingMarkup, [], 'Every Ayah must have source Tajweed text');
  assert.deepEqual(mismatchedText, [], 'Tajweed markup must preserve the canonical Arabic text');
  console.info('Full Quran Tajweed audit:', JSON.stringify({
    ayahs: totalAyahs, pages: pageNumbers.size, colouredAyahs: coloredAyahs,
    mirrorRecoveries: mirrorRecoveries.length, uncolouredByBoth: uncoloredByBoth.length,
    uncolouredAyahKeys: uncoloredByBoth
  }));
});

test('page Tajweed edition fills only matching unmarked ayahs without replacing existing annotations', () => {
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  const start = server.indexOf('function normalizeMadinahArabic(value) {');
  const end = server.indexOf('async function fetchQuranMirror', start);
  assert.ok(start >= 0 && end > start, 'Page Tajweed merge helpers must be present');
  const context = { module: { exports: {} } };
  vm.runInNewContext(server.slice(start, end) + '\nmodule.exports = { parseAlQuranTajweed, mergeTajweedEdition };', context);
  const { parseAlQuranTajweed: parse, mergeTajweedEdition } = context.module.exports;
  const markup = '[g[بِسْمِ]][n[ اللَّهِ]]';
  const segments = parse(markup);
  const page = { page: 1, ayahs: [
    { surahNumber: 1, numberInSurah: 1, text: 'بِسْمِ اللَّهِ', tajweedSegments: [{ text: 'بِسْمِ اللَّهِ', className: '' }] },
    { surahNumber: 1, numberInSurah: 2, text: 'ٱلْحَمْدُ لِلَّٰهِ', tajweedSegments: [{ text: 'ٱلْحَمْدُ لِلَّٰهِ', className: 'tj-ghunnah' }] },
    { surahNumber: 1, numberInSurah: 3, text: 'مَالِكِ يَوْمِ الدِّينِ', tajweedSegments: [{ text: 'مَالِكِ يَوْمِ الدِّينِ', className: '' }] }
  ] };
  const annotations = new Map([
    ['1:1', { markup, segments }],
    ['1:3', { markup: '[n[نصٌّ مختلف]]', segments: parse('[n[نصٌّ مختلف]]') }]
  ]);
  const merged = mergeTajweedEdition(page, annotations);
  assert.equal(merged.ayahs[0].tajweedSource, 'quran-tajweed');
  assert.ok(merged.ayahs[0].tajweedSegments.some(segment => segment.className === 'tj-ghunnah'));
  assert.equal(merged.ayahs[1].tajweedSegments[0].className, 'tj-ghunnah', 'Existing provider annotations must remain untouched');
  assert.equal(merged.ayahs[2].tajweedSegments[0].className, '', 'Mismatched edition text must never be overlaid');
  assert.equal(merged.tajweedComplete, false);
});

test('Official Tajweed merge marks source completeness separately from Ayahs with actual rules', () => {
  const start = server.indexOf('function normalizeMadinahArabic(value) {');
  const end = server.indexOf('async function fetchQuranMirror', start);
  assert.ok(start >= 0 && end > start, 'Official Tajweed merge helpers must be present');
  const context = { module: { exports: {} }, console };
  vm.runInNewContext(server.slice(start, end) + '\nmodule.exports = { applyTajweedToPage };', context);
  const applyTajweedToPage = context.module.exports.applyTajweedToPage;
  const page = { page: 1, ayahs: [
    { surahNumber: 1, numberInSurah: 1, text: 'بِسْمِ اللَّهِ', words: [], tajweedSegments: [] },
    { surahNumber: 1, numberInSurah: 2, text: 'الْحَمْدُ لِلَّهِ', words: [], tajweedSegments: [] }
  ] };
  const official = new Map([
    ['1:1', '<tajweed class=ghunnah>ب</tajweed>ِسْمِ اللَّهِ'],
    ['1:2', 'الْحَمْدُ لِلَّهِ']
  ]);
  const result = applyTajweedToPage(page, official);
  assert.equal(result.tajweedComplete, true, 'Every verse has official source text even if a verse has no Tajweed rule');
  assert.equal(result.tajweedCoverage.totalAyahs, 2);
  assert.equal(result.tajweedCoverage.sourcedAyahs, 2);
  assert.equal(result.tajweedCoverage.coloredAyahs, 1);
  assert.deepEqual(Array.from(result.tajweedCoverage.uncoloredAyahs), ['1:2']);
  assert.deepEqual(Array.from(result.tajweedCoverage.missingAyahs), []);
});

test('every Quran Foundation HTML rule and quran-tajweed shortcode maps to its correct Tajweed family', () => {
  const html = '<tajweed class=ham_wasl>ٱ</tajweed><tajweed class=slnt>ا</tajweed>' +
    '<tajweed class=madda_normal>ـٰ</tajweed><tajweed class=madda_permissible>ي</tajweed>' +
    '<tajweed class=madda_necessary>ا</tajweed><tajweed class=madda_obligatory>ا</tajweed>' +
    '<tajweed class=madda_obligatory_mottasel>و</tajweed><tajweed class=madda_obligatory_monfasel>و</tajweed>' +
    '<tajweed class=qalaqah>ق</tajweed><tajweed class=ikhafa>ن</tajweed>' +
    '<tajweed class=ikhafa_shafawi>م</tajweed><tajweed class=iqlab>ن</tajweed>' +
    '<tajweed class=idgham_shafawi>م</tajweed><tajweed class=idgham_ghunnah>ن</tajweed>' +
    '<tajweed class=idgham_wo_ghunnah>ل</tajweed><tajweed class=idgham_mutajanisayn>ت</tajweed>' +
    '<tajweed class=idgham_mutaqaribayn>ق</tajweed><tajweed class=ghunnah>ن</tajweed>';
  const expected = [
    'tj-silent','tj-silent','tj-madd-normal','tj-madd-permissible','tj-madd-necessary',
    'tj-madd-obligatory','tj-madd-obligatory-connected','tj-madd-obligatory-separated','tj-qalqalah','tj-ikhfa','tj-ikhfa-shafawi','tj-iqlab',
    'tj-idgham-shafawi','tj-idgham-ghunnah','tj-idgham-no-ghunnah',
    'tj-idgham-mutajanisayn','tj-idgham-mutaqaribayn','tj-ghunnah'
  ];
  const parsed = parseAlQuranTajweed(html.replace(/<\/tajweed><tajweed/g, '</tajweed> <tajweed'));
  assert.deepEqual(Array.from(parsed.filter(token => token.className), token => token.className), expected);
  const shortcode = '[h[ٱ]][s[ا]][n[ـٰ]][p[ي]][m[ا]][o[ا]][madda_obligatory_mottasel[و]][madda_obligatory_monfasel[و]][q[ق]][f[ن]][c[م]][i[ن]][w[م]][a[ن]][u[ل]][d[ت]][b[ق]][g[ن]]';
  assert.deepEqual(Array.from(parseAlQuranTajweed(shortcode.replace(/\]\]\[/g, ']] [')).filter(token => token.className), token => token.className), expected);
  assert.equal(parsed.map(token => token.text).join('').replace(/\s/g, ''), 'ٱاـٰيااووقنمنمنلتقن');
});


test('QCF V4 embedded CPAL slots use the complete Atlas seven-colour Tajweed palette', () => {
  const reader = fs.readFileSync(path.join(__dirname, '..', 'client', 'src', 'components', 'QuranMushafReader.tsx'), 'utf8');
  const match = reader.match(/const atlasTajweedOverrides = \[([\s\S]*?)\]\.join\(', '\);/);
  assert.ok(match, 'QCF V4 must register an explicit override-colors palette');
  const actual = Array.from(match[1].matchAll(/'(\d+) (#[0-9a-f]{6})'/gi), item => [Number(item[1]), item[2].toLowerCase()]);
  assert.deepEqual(actual, [
    [1, '#9ca3af'], [2, '#9ca3af'], [3, '#b91c1c'], [4, '#f05a24'],
    [5, '#f05a24'], [6, '#16a34a'], [7, '#1d4ed8'], [8, '#38bdf8'],
    [9, '#ef4444'], [15, '#9ca3af']
  ], 'Every QCF V4 Tajweed CPAL slot must map to the Atlas guide');
  assert.match(reader, /override-colors: ' \+ atlasTajweedOverrides/, 'The palette overrides must be applied to the loaded font');
  assert.match(reader, /if \(\/firefox\/i\.test\(navigator\.userAgent\)\) return;/, 'Firefox must use annotated Unicode spans rather than fixed-colour OT-SVG glyphs');
});


test('Tajweed colour guide lists all seven colours and opens as a visible in-flow panel', () => {
  const reader = fs.readFileSync(path.join(__dirname, '..', 'client', 'src', 'components', 'QuranMushafReader.tsx'), 'utf8');
  const styles = fs.readFileSync(path.join(__dirname, '..', 'client', 'src', 'styles', 'quran-frozen.css'), 'utf8');
  const guide = reader.slice(reader.indexOf('function TajweedColourGuide()'), reader.indexOf('export function QuranMushafReader'));
  const tones = Array.from(guide.matchAll(/tone: '([^']+)'/g), match => match[1]);
  assert.deepEqual(tones, ['deep-red','red','orange-red','green','dark-blue','light-blue','grey']);
  assert.match(reader, /id="quran-tajweed-colour-guide" role="region"/);
  assert.match(reader, /Close Tajweed colour guide/);
  assert.doesNotMatch(reader, /<AnimatePresence initial=\{false\}>\{tajweedLegendVisible/);
  assert.match(styles, /\.quran-mobile-shell \.quran-mobile-tajweed-legend\s*\{[\s\S]*?position:relative !important;[\s\S]*?z-index:40 !important;[\s\S]*?overflow:visible !important;/);
});
