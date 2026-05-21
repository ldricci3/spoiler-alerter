/**
 * Spoiler Alerter — Core Scanner Tests
 *
 * Tests for the pure logic extracted into core/scanner.js.
 * Uses jsdom for DOM simulation.
 */

const {
  buildShowRegex,
  normalizeShowName,
  isDuplicate,
  shouldSkipElement,
  findSemanticParent,
  scanTextNode,
  SKIP_TAGS,
  MIN_TEXT_LENGTH,
} = require('../core/scanner');

// ─────────────────────────────────────────────
// buildShowRegex
// ─────────────────────────────────────────────
describe('buildShowRegex', () => {
  test('returns null for empty array', () => {
    expect(buildShowRegex([])).toBeNull();
  });

  test('returns null for null/undefined', () => {
    expect(buildShowRegex(null)).toBeNull();
    expect(buildShowRegex(undefined)).toBeNull();
  });

  test('single show produces a working regex', () => {
    const regex = buildShowRegex(['Breaking Bad']);
    expect(regex).toBeInstanceOf(RegExp);
    expect(regex.test('I love Breaking Bad')).toBe(true);
    expect(regex.test('no match here')).toBe(false);
  });

  test('multiple shows produce alternation regex', () => {
    const regex = buildShowRegex(['Breaking Bad', 'Severance', 'Lost']);
    expect(regex.test('Severance is great')).toBe(true);
    expect(regex.test('Breaking Bad finale')).toBe(true);
    expect(regex.test('Lost was confusing')).toBe(true);
    expect(regex.test('nothing relevant')).toBe(false);
  });

  test('is case-insensitive', () => {
    const regex = buildShowRegex(['Breaking Bad']);
    expect(regex.test('breaking bad')).toBe(true);
    expect(regex.test('BREAKING BAD')).toBe(true);
    expect(regex.test('bReAkInG bAd')).toBe(true);
  });

  test('escapes special regex characters', () => {
    const regex = buildShowRegex(['Mr. Robot', '9-1-1', 'WandaVision (2021)']);
    expect(regex.test('Mr. Robot was amazing')).toBe(true);
    expect(regex.test('Mr! Robot')).toBe(false); // dot should be literal
    expect(regex.test('9-1-1 season 5')).toBe(true);
    expect(regex.test('WandaVision (2021) review')).toBe(true);
  });

  test('uses word boundaries (lookaround)', () => {
    const regex = buildShowRegex(['The Wire']);
    expect(regex.test('The Wire is HBO best')).toBe(true);
    // "TheWire" — no word boundary between The and Wire as one word
    expect(regex.test('TheWire')).toBe(false);
  });

  test('word boundaries with common show names', () => {
    // "Lost" with word boundaries — matches standalone "Lost"
    const regex = buildShowRegex(['Lost']);
    expect(regex.test('Lost season finale')).toBe(true);
    expect(regex.test('The show Lost was great')).toBe(true);
    // Word boundary: "lost" as a standalone word in a sentence
    expect(regex.test("I'm lost in the woods")).toBe(true);
    // "lost" embedded in another word — no word boundary
    expect(regex.test('flossthread')).toBe(false);
  });

  test('match at start, middle, and end of text', () => {
    const regex = buildShowRegex(['Severance']);
    expect(regex.test('Severance is a show')).toBe(true);
    expect(regex.test('I watched Severance yesterday')).toBe(true);
    expect(regex.test('Have you seen Severance')).toBe(true);
  });
});

// ─────────────────────────────────────────────
// normalizeShowName
// ─────────────────────────────────────────────
describe('normalizeShowName', () => {
  test('trims whitespace', () => {
    expect(normalizeShowName('  Breaking Bad  ')).toBe('Breaking Bad');
  });

  test('returns empty string for null/undefined', () => {
    expect(normalizeShowName(null)).toBe('');
    expect(normalizeShowName(undefined)).toBe('');
  });

  test('returns empty string for whitespace-only', () => {
    expect(normalizeShowName('   ')).toBe('');
  });

  test('preserves valid names', () => {
    expect(normalizeShowName('The Last of Us')).toBe('The Last of Us');
  });
});

// ─────────────────────────────────────────────
// isDuplicate
// ─────────────────────────────────────────────
describe('isDuplicate', () => {
  const existing = ['Breaking Bad', 'Severance', 'Lost'];

  test('detects exact duplicate', () => {
    expect(isDuplicate('Breaking Bad', existing)).toBe(true);
  });

  test('detects case-insensitive duplicate', () => {
    expect(isDuplicate('breaking bad', existing)).toBe(true);
    expect(isDuplicate('SEVERANCE', existing)).toBe(true);
  });

  test('returns false for new show', () => {
    expect(isDuplicate('The Wire', existing)).toBe(false);
  });

  test('treats empty string as duplicate (invalid)', () => {
    expect(isDuplicate('', existing)).toBe(true);
  });

  test('treats whitespace-only as duplicate (invalid)', () => {
    expect(isDuplicate('   ', existing)).toBe(true);
  });

  test('trims before comparing', () => {
    expect(isDuplicate('  Lost  ', existing)).toBe(true);
  });
});

// ─────────────────────────────────────────────
// shouldSkipElement
// ─────────────────────────────────────────────
describe('shouldSkipElement', () => {
  const PROCESSED = 'data-spoiler-alerter';

  test('skips null element', () => {
    expect(shouldSkipElement(null, PROCESSED)).toBe(true);
  });

  test('skips SCRIPT tags', () => {
    const el = document.createElement('script');
    expect(shouldSkipElement(el, PROCESSED)).toBe(true);
  });

  test('skips STYLE tags', () => {
    const el = document.createElement('style');
    expect(shouldSkipElement(el, PROCESSED)).toBe(true);
  });

  test('skips NOSCRIPT tags', () => {
    const el = document.createElement('noscript');
    expect(shouldSkipElement(el, PROCESSED)).toBe(true);
  });

  test('skips CODE tags', () => {
    const el = document.createElement('code');
    expect(shouldSkipElement(el, PROCESSED)).toBe(true);
  });

  test('skips PRE tags', () => {
    const el = document.createElement('pre');
    expect(shouldSkipElement(el, PROCESSED)).toBe(true);
  });

  test('skips INPUT tags', () => {
    const el = document.createElement('input');
    expect(shouldSkipElement(el, PROCESSED)).toBe(true);
  });

  test('skips TEXTAREA tags', () => {
    const el = document.createElement('textarea');
    expect(shouldSkipElement(el, PROCESSED)).toBe(true);
  });

  test('does NOT skip P tags', () => {
    const el = document.createElement('p');
    document.body.appendChild(el);
    expect(shouldSkipElement(el, PROCESSED)).toBe(false);
    el.remove();
  });

  test('does NOT skip DIV tags', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    expect(shouldSkipElement(el, PROCESSED)).toBe(false);
    el.remove();
  });

  test('does NOT skip SPAN tags', () => {
    const el = document.createElement('span');
    document.body.appendChild(el);
    expect(shouldSkipElement(el, PROCESSED)).toBe(false);
    el.remove();
  });

  test('skips already-processed elements', () => {
    const parent = document.createElement('div');
    parent.setAttribute(PROCESSED, 'blurred');
    const child = document.createElement('span');
    parent.appendChild(child);
    document.body.appendChild(parent);

    expect(shouldSkipElement(child, PROCESSED)).toBe(true);

    parent.remove();
  });

  test('skips elements inside spoiler-alerter-overlay', () => {
    const overlay = document.createElement('div');
    overlay.className = 'spoiler-alerter-overlay';
    const inner = document.createElement('span');
    overlay.appendChild(inner);
    document.body.appendChild(overlay);

    expect(shouldSkipElement(inner, PROCESSED)).toBe(true);

    overlay.remove();
  });

  test('all SKIP_TAGS are properly skipped', () => {
    for (const tagName of SKIP_TAGS) {
      const el = document.createElement(tagName.toLowerCase());
      expect(shouldSkipElement(el, PROCESSED)).toBe(true);
    }
  });
});

// ─────────────────────────────────────────────
// findSemanticParent
// ─────────────────────────────────────────────
describe('findSemanticParent', () => {
  // Helper to create a text node with enough content
  function longText(content) {
    if (!content) content = 'This is some long enough text that exceeds the minimum length threshold for scanning.';
    return document.createTextNode(content);
  }

  afterEach(() => {
    // Clean up any elements added to body
    document.body.innerHTML = '';
  });

  test('text node inside a <p> returns the <p>', () => {
    const p = document.createElement('p');
    const text = longText();
    p.appendChild(text);
    document.body.appendChild(p);

    expect(findSemanticParent(text)).toBe(p);
  });

  test('text node inside a <li> returns the <li>', () => {
    const ul = document.createElement('ul');
    const li = document.createElement('li');
    const text = longText();
    li.appendChild(text);
    ul.appendChild(li);
    document.body.appendChild(ul);

    expect(findSemanticParent(text)).toBe(li);
  });

  test('text node inside <span> inside <p> returns the <p>', () => {
    const p = document.createElement('p');
    const span = document.createElement('span');
    const text = longText();
    span.appendChild(text);
    p.appendChild(span);
    document.body.appendChild(p);

    expect(findSemanticParent(text)).toBe(p);
  });

  test('text node inside <em> inside <p> returns the <p>', () => {
    const p = document.createElement('p');
    const em = document.createElement('em');
    const text = longText();
    em.appendChild(text);
    p.appendChild(em);
    document.body.appendChild(p);

    expect(findSemanticParent(text)).toBe(p);
  });

  test('text node inside <a> inside <p> returns the <p>', () => {
    const p = document.createElement('p');
    const a = document.createElement('a');
    const text = longText();
    a.appendChild(text);
    p.appendChild(a);
    document.body.appendChild(p);

    expect(findSemanticParent(text)).toBe(p);
  });

  test('text node inside <article> returns the <article>', () => {
    const article = document.createElement('article');
    const text = longText();
    article.appendChild(text);
    document.body.appendChild(article);

    expect(findSemanticParent(text)).toBe(article);
  });

  test('text node inside <blockquote> returns the <blockquote>', () => {
    const bq = document.createElement('blockquote');
    const text = longText();
    bq.appendChild(text);
    document.body.appendChild(bq);

    expect(findSemanticParent(text)).toBe(bq);
  });

  test('text node inside heading tags returns the heading', () => {
    for (const tag of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']) {
      const heading = document.createElement(tag);
      const text = longText();
      heading.appendChild(text);
      document.body.appendChild(heading);

      expect(findSemanticParent(text)).toBe(heading);
      heading.remove();
    }
  });

  test('returns null for text node directly under <body>', () => {
    const text = longText();
    document.body.appendChild(text);

    // parentElement is body — should return null
    expect(findSemanticParent(text)).toBeNull();
  });

  test('returns null for very short text content', () => {
    const p = document.createElement('p');
    const text = document.createTextNode('short');
    p.appendChild(text);
    document.body.appendChild(p);

    // The <p> has text < MIN_TEXT_LENGTH
    expect(findSemanticParent(text)).toBeNull();
  });

  test('returns null when textNode has no parentElement', () => {
    const text = document.createTextNode('orphan text node with enough characters to be long enough');
    // Not attached to DOM
    expect(findSemanticParent(text)).toBeNull();
  });

  test('nested deep in many divs picks the closest semantic parent', () => {
    const outer = document.createElement('div');
    const mid = document.createElement('div');
    const inner = document.createElement('div');
    const p = document.createElement('p');
    const text = longText();

    p.appendChild(text);
    inner.appendChild(p);
    mid.appendChild(inner);
    outer.appendChild(mid);
    document.body.appendChild(outer);

    // Should find the <p>, not the outer divs
    expect(findSemanticParent(text)).toBe(p);
  });

  test('div with sufficient text is a valid parent', () => {
    const div = document.createElement('div');
    const text = longText();
    div.appendChild(text);
    document.body.appendChild(div);

    expect(findSemanticParent(text)).toBe(div);
  });
});

// ─────────────────────────────────────────────
// scanTextNode
// ─────────────────────────────────────────────
describe('scanTextNode', () => {
  test('detects show name in text', () => {
    const regex = buildShowRegex(['Breaking Bad']);
    const text = document.createTextNode('I just finished Breaking Bad');
    expect(scanTextNode(text, regex)).toBe(true);
  });

  test('returns false for non-matching text', () => {
    const regex = buildShowRegex(['Breaking Bad']);
    const text = document.createTextNode('The weather is nice today');
    expect(scanTextNode(text, regex)).toBe(false);
  });

  test('case-insensitive matching works', () => {
    const regex = buildShowRegex(['Severance']);
    const text = document.createTextNode('severance season 2 was incredible');
    expect(scanTextNode(text, regex)).toBe(true);
  });

  test('returns false for null textNode', () => {
    const regex = buildShowRegex(['Test']);
    expect(scanTextNode(null, regex)).toBe(false);
  });

  test('returns false for null regex', () => {
    const text = document.createTextNode('some text');
    expect(scanTextNode(text, null)).toBe(false);
  });

  test('detects multiple shows in same text', () => {
    const regex = buildShowRegex(['Breaking Bad', 'Severance']);
    const text = document.createTextNode('Breaking Bad and Severance are both great');
    expect(scanTextNode(text, regex)).toBe(true);
  });

  test('show name at start of text', () => {
    const regex = buildShowRegex(['Lost']);
    const text = document.createTextNode('Lost has a weird ending');
    expect(scanTextNode(text, regex)).toBe(true);
  });

  test('show name at end of text', () => {
    const regex = buildShowRegex(['Lost']);
    const text = document.createTextNode('My favorite show is Lost');
    expect(scanTextNode(text, regex)).toBe(true);
  });

  test('show name in middle of text', () => {
    const regex = buildShowRegex(['Lost']);
    const text = document.createTextNode('The show Lost was revolutionary');
    expect(scanTextNode(text, regex)).toBe(true);
  });

  test('word boundary prevents matching inside other words', () => {
    const regex = buildShowRegex(['Lost']);
    // "Lost" embedded in "flossthread" — no word boundary
    const text = document.createTextNode('flossthread');
    expect(scanTextNode(text, regex)).toBe(false);
  });

  test('handles text node with nodeValue instead of textContent', () => {
    const regex = buildShowRegex(['Severance']);
    // Create a text node and verify it works via nodeValue
    const text = document.createTextNode('Severance episode 1');
    expect(text.nodeValue).toBe('Severance episode 1');
    expect(scanTextNode(text, regex)).toBe(true);
  });
});

// ─────────────────────────────────────────────
// Integration: full scan flow simulation
// ─────────────────────────────────────────────
describe('integration: scan flow', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('full pipeline: build regex, scan nodes, find parents', () => {
    // Set up a mini page
    const article = document.createElement('article');
    const p1 = document.createElement('p');
    p1.textContent = 'This paragraph discusses the TV show Breaking Bad and what happens in the final season with lots of details.';
    const p2 = document.createElement('p');
    p2.textContent = 'This paragraph is about cooking recipes and has nothing to do with TV shows at all whatsoever.';
    article.appendChild(p1);
    article.appendChild(p2);
    document.body.appendChild(article);

    const regex = buildShowRegex(['Breaking Bad']);

    // Walk text nodes
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT
    );

    const matches = [];
    let node;
    while ((node = walker.nextNode())) {
      if (scanTextNode(node, regex)) {
        const parent = findSemanticParent(node);
        if (parent) matches.push(parent);
      }
    }

    expect(matches).toHaveLength(1);
    expect(matches[0]).toBe(p1);
  });

  test('multiple shows match different paragraphs', () => {
    const div = document.createElement('div');
    const p1 = document.createElement('p');
    p1.textContent = 'Breaking Bad is a masterpiece of television that changed the game for all dramas.';
    const p2 = document.createElement('p');
    p2.textContent = 'Severance on Apple TV+ is a mind-bending thriller that keeps you guessing every episode.';
    const p3 = document.createElement('p');
    p3.textContent = 'The weather today is sunny and warm with no chance of rain in the afternoon forecast.';
    div.appendChild(p1);
    div.appendChild(p2);
    div.appendChild(p3);
    document.body.appendChild(div);

    const regex = buildShowRegex(['Breaking Bad', 'Severance']);

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT
    );

    const matches = [];
    let node;
    while ((node = walker.nextNode())) {
      if (scanTextNode(node, regex)) {
        const parent = findSemanticParent(node);
        if (parent && !matches.includes(parent)) matches.push(parent);
      }
    }

    expect(matches).toHaveLength(2);
    expect(matches).toContain(p1);
    expect(matches).toContain(p2);
  });

  test('skip elements inside script tags', () => {
    const div = document.createElement('div');
    const script = document.createElement('script');
    script.textContent = 'var show = "Breaking Bad"; // should be ignored even though it has enough length';
    const p = document.createElement('p');
    p.textContent = 'This is a normal paragraph about the weather and has nothing about any TV shows in it at all.';
    div.appendChild(script);
    div.appendChild(p);
    document.body.appendChild(div);

    const regex = buildShowRegex(['Breaking Bad']);

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: function (node) {
          if (shouldSkipElement(node.parentElement, 'data-spoiler-alerter')) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    const matches = [];
    let node;
    while ((node = walker.nextNode())) {
      if (scanTextNode(node, regex)) {
        matches.push(node);
      }
    }

    // Script content should have been skipped — no matches
    expect(matches).toHaveLength(0);
  });
});
