/**
 * Spoiler Alerter — Core Scanner Tests (Node.js built-in runner)
 *
 * Run with: node tests/scanner.node.test.js
 *
 * Tests pure logic from core/scanner.js that doesn't require a DOM.
 * For full DOM tests (findSemanticParent, shouldSkipElement with DOM),
 * use Jest with jsdom: npm test
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildShowRegex,
  normalizeShowName,
  isDuplicate,
  scanTextNode,
  shouldSkipElement,
  SKIP_TAGS,
  MIN_TEXT_LENGTH,
} = require('../core/scanner');

// ─────────────────────────────────────────────
// buildShowRegex
// ─────────────────────────────────────────────
test('buildShowRegex: returns null for empty array', () => {
  assert.strictEqual(buildShowRegex([]), null);
});

test('buildShowRegex: returns null for null/undefined', () => {
  assert.strictEqual(buildShowRegex(null), null);
  assert.strictEqual(buildShowRegex(undefined), null);
});

test('buildShowRegex: single show produces working regex', () => {
  const regex = buildShowRegex(['Breaking Bad']);
  assert.ok(regex instanceof RegExp);
  assert.ok(regex.test('I love Breaking Bad'));
  assert.ok(!regex.test('no match here'));
});

test('buildShowRegex: multiple shows produce alternation regex', () => {
  const regex = buildShowRegex(['Breaking Bad', 'Severance', 'Lost']);
  assert.ok(regex.test('Severance is great'));
  assert.ok(regex.test('Breaking Bad finale'));
  assert.ok(regex.test('Lost was confusing'));
  assert.ok(!regex.test('nothing relevant'));
});

test('buildShowRegex: case-insensitive', () => {
  const regex = buildShowRegex(['Breaking Bad']);
  assert.ok(regex.test('breaking bad'));
  assert.ok(regex.test('BREAKING BAD'));
  assert.ok(regex.test('bReAkInG bAd'));
});

test('buildShowRegex: escapes special regex characters', () => {
  const regex = buildShowRegex(['Mr. Robot', '9-1-1', 'WandaVision (2021)']);
  assert.ok(regex.test('Mr. Robot was amazing'));
  assert.ok(!regex.test('Mr! Robot')); // dot is literal
  assert.ok(regex.test('9-1-1 season 5'));
  assert.ok(regex.test('WandaVision (2021) review'));
});

test('buildShowRegex: word boundaries', () => {
  const regex = buildShowRegex(['The Wire']);
  assert.ok(regex.test('The Wire is HBO best'));
  assert.ok(!regex.test('TheWire')); // no word boundary
});

test('buildShowRegex: "Lost" matches standalone word', () => {
  const regex = buildShowRegex(['Lost']);
  assert.ok(regex.test('Lost season finale'));
  assert.ok(regex.test('The show Lost was great'));
  // "lost" as standalone word in sentence - still matches (word boundary)
  assert.ok(regex.test("I'm lost in the woods"));
  // embedded in another word — no match
  assert.ok(!regex.test('flossthread'));
});

test('buildShowRegex: match at start, middle, end', () => {
  const regex = buildShowRegex(['Severance']);
  assert.ok(regex.test('Severance is a show'));
  assert.ok(regex.test('I watched Severance yesterday'));
  assert.ok(regex.test('Have you seen Severance'));
});

// ─────────────────────────────────────────────
// normalizeShowName
// ─────────────────────────────────────────────
test('normalizeShowName: trims whitespace', () => {
  assert.strictEqual(normalizeShowName('  Breaking Bad  '), 'Breaking Bad');
});

test('normalizeShowName: returns empty for null/undefined', () => {
  assert.strictEqual(normalizeShowName(null), '');
  assert.strictEqual(normalizeShowName(undefined), '');
});

test('normalizeShowName: returns empty for whitespace-only', () => {
  assert.strictEqual(normalizeShowName('   '), '');
});

test('normalizeShowName: preserves valid names', () => {
  assert.strictEqual(normalizeShowName('The Last of Us'), 'The Last of Us');
});

// ─────────────────────────────────────────────
// isDuplicate
// ─────────────────────────────────────────────
test('isDuplicate: detects exact duplicate', () => {
  assert.ok(isDuplicate('Breaking Bad', ['Breaking Bad', 'Severance']));
});

test('isDuplicate: case-insensitive', () => {
  assert.ok(isDuplicate('breaking bad', ['Breaking Bad', 'Severance']));
  assert.ok(isDuplicate('SEVERANCE', ['Breaking Bad', 'Severance']));
});

test('isDuplicate: returns false for new show', () => {
  assert.ok(!isDuplicate('The Wire', ['Breaking Bad', 'Severance']));
});

test('isDuplicate: empty string treated as invalid', () => {
  assert.ok(isDuplicate('', ['Breaking Bad']));
});

test('isDuplicate: whitespace-only treated as invalid', () => {
  assert.ok(isDuplicate('   ', ['Breaking Bad']));
});

test('isDuplicate: trims before comparing', () => {
  assert.ok(isDuplicate('  Lost  ', ['Lost', 'Severance']));
});

// ─────────────────────────────────────────────
// scanTextNode (using mock text nodes)
// ─────────────────────────────────────────────
// Since we don't have jsdom here, create minimal text node mocks
function mockTextNode(text) {
  return { textContent: text, nodeValue: text, nodeType: 3 };
}

test('scanTextNode: detects show name', () => {
  const regex = buildShowRegex(['Breaking Bad']);
  assert.ok(scanTextNode(mockTextNode('I just finished Breaking Bad'), regex));
});

test('scanTextNode: returns false for non-match', () => {
  const regex = buildShowRegex(['Breaking Bad']);
  assert.ok(!scanTextNode(mockTextNode('The weather is nice today'), regex));
});

test('scanTextNode: case-insensitive', () => {
  const regex = buildShowRegex(['Severance']);
  assert.ok(scanTextNode(mockTextNode('severance season 2 was incredible'), regex));
});

test('scanTextNode: returns false for null node', () => {
  const regex = buildShowRegex(['Test']);
  assert.ok(!scanTextNode(null, regex));
});

test('scanTextNode: returns false for null regex', () => {
  assert.ok(!scanTextNode(mockTextNode('text'), null));
});

test('scanTextNode: multiple shows in same text', () => {
  const regex = buildShowRegex(['Breaking Bad', 'Severance']);
  assert.ok(scanTextNode(mockTextNode('Breaking Bad and Severance are great'), regex));
});

test('scanTextNode: show at start', () => {
  const regex = buildShowRegex(['Lost']);
  assert.ok(scanTextNode(mockTextNode('Lost has a weird ending'), regex));
});

test('scanTextNode: show at end', () => {
  const regex = buildShowRegex(['Lost']);
  assert.ok(scanTextNode(mockTextNode('My favorite show is Lost'), regex));
});

test('scanTextNode: show in middle', () => {
  const regex = buildShowRegex(['Lost']);
  assert.ok(scanTextNode(mockTextNode('The show Lost was revolutionary'), regex));
});

test('scanTextNode: word boundary prevents mid-word match', () => {
  const regex = buildShowRegex(['Lost']);
  assert.ok(!scanTextNode(mockTextNode('flossthread'), regex));
});

// ─────────────────────────────────────────────
// shouldSkipElement (partial — no real DOM)
// ─────────────────────────────────────────────
test('shouldSkipElement: returns true for null', () => {
  assert.ok(shouldSkipElement(null, 'data-spoiler-alerter'));
});

test('shouldSkipElement: returns true for SKIP_TAGS', () => {
  for (const tag of SKIP_TAGS) {
    const mock = { tagName: tag, closest: () => null };
    assert.ok(shouldSkipElement(mock, 'data-spoiler-alerter'), `Expected ${tag} to be skipped`);
  }
});

test('shouldSkipElement: returns false for normal tags', () => {
  for (const tag of ['P', 'DIV', 'SPAN', 'LI', 'ARTICLE']) {
    const mock = { tagName: tag, closest: () => null };
    assert.ok(!shouldSkipElement(mock, 'data-spoiler-alerter'), `Expected ${tag} NOT to be skipped`);
  }
});

// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────
test('MIN_TEXT_LENGTH is 20', () => {
  assert.strictEqual(MIN_TEXT_LENGTH, 20);
});

test('SKIP_TAGS includes expected tags', () => {
  for (const tag of ['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'INPUT', 'TEXTAREA']) {
    assert.ok(SKIP_TAGS.has(tag), `Expected SKIP_TAGS to include ${tag}`);
  }
});
