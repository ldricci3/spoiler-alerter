// ── Spoiler Alerter — Core Scanner Logic ──
// Pure functions extracted for testability. No Chrome API dependencies.

(function (exports) {
  'use strict';

  const MIN_TEXT_LENGTH = 20;

  // Tags whose content should never be scanned
  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'CANVAS', 'VIDEO', 'AUDIO',
    'IMG', 'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'CODE', 'PRE',
  ]);

  // Tags that are good blur boundaries (semantic containers)
  const SEMANTIC_PARENTS = new Set([
    'P', 'LI', 'ARTICLE', 'BLOCKQUOTE', 'DIV', 'SECTION',
    'TD', 'TH', 'FIGCAPTION', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  ]);

  // Inline tags we walk through to find a block parent
  const INLINE_TAGS = new Set(['SPAN', 'A', 'EM', 'STRONG', 'B', 'I', 'MARK', 'SMALL', 'SUB', 'SUP']);

  /**
   * Build a regex that matches any of the given show names.
   * Returns null if the list is empty.
   *
   * Uses word boundaries for matching. Case-insensitive.
   */
  function buildShowRegex(shows) {
    if (!shows || shows.length === 0) return null;

    const escaped = shows.map(function (s) {
      return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    });

    // Use lookaround instead of \b for word boundaries.
    // \b fails when the show name starts/ends with non-word chars like "(" or ")"
    return new RegExp('(?<![\\w])(' + escaped.join('|') + ')(?![\\w])', 'i');
  }

  /**
   * Normalize a show name for storage: trim whitespace.
   * Returns empty string if input is falsy or whitespace-only.
   */
  function normalizeShowName(name) {
    if (!name) return '';
    return name.trim();
  }

  /**
   * Check if a show name is a duplicate in the list (case-insensitive).
   */
  function isDuplicate(name, existingShows) {
    var normalized = normalizeShowName(name).toLowerCase();
    if (!normalized) return true; // empty is treated as duplicate / invalid
    return existingShows.some(function (s) {
      return s.toLowerCase() === normalized;
    });
  }

  /**
   * Determine whether an element should be skipped during scanning.
   *
   * @param {Element} element - The parent element of a text node
   * @param {string} processedAttr - The attribute name used to mark processed elements
   * @returns {boolean} true if the element should be skipped
   */
  function shouldSkipElement(element, processedAttr) {
    if (!element) return true;

    // Skip known non-content tags
    if (SKIP_TAGS.has(element.tagName)) return true;

    // Skip already-processed elements
    if (processedAttr && element.closest && element.closest('[' + processedAttr + ']')) return true;

    // Skip our own overlay elements
    if (element.closest && element.closest('.spoiler-alerter-overlay')) return true;

    return false;
  }

  /**
   * Find the best semantically meaningful parent element to blur.
   * Walks up the DOM tree (max 5 levels) looking for a block-level container.
   *
   * Returns null if no suitable parent found, or if the candidate is too small
   * or is the document body/html.
   *
   * @param {Node} textNode - The matched text node
   * @returns {Element|null}
   */
  function findSemanticParent(textNode) {
    var el = textNode.parentElement;
    if (!el) return null;

    var candidate = el;
    var depth = 0;

    while (el && depth < 5) {
      if (SEMANTIC_PARENTS.has(el.tagName)) {
        candidate = el;
        break;
      }
      if (INLINE_TAGS.has(el.tagName)) {
        // Walk through inline tags to find a block parent
        candidate = el;
        el = el.parentElement;
        depth++;
        continue;
      }
      // If we hit an element that isn't inline or semantic, use it if reasonable
      if (el.tagName && !INLINE_TAGS.has(el.tagName)) {
        candidate = el;
        break;
      }
      el = el.parentElement;
      depth++;
    }

    // Don't blur body or html
    if (!candidate) return null;
    if (candidate.tagName === 'BODY' || candidate.tagName === 'HTML') return null;

    // Don't blur elements with very little text content
    var text = candidate.textContent || '';
    if (text.trim().length < MIN_TEXT_LENGTH) return null;

    return candidate;
  }

  /**
   * Test whether a text node's content matches the spoiler regex.
   *
   * @param {Node} textNode
   * @param {RegExp} regex
   * @returns {boolean}
   */
  function scanTextNode(textNode, regex) {
    if (!textNode || !regex) return false;
    var content = textNode.textContent || textNode.nodeValue || '';
    return regex.test(content);
  }

  // ── Export ──
  var api = {
    buildShowRegex: buildShowRegex,
    normalizeShowName: normalizeShowName,
    isDuplicate: isDuplicate,
    shouldSkipElement: shouldSkipElement,
    findSemanticParent: findSemanticParent,
    scanTextNode: scanTextNode,
    SKIP_TAGS: SKIP_TAGS,
    SEMANTIC_PARENTS: SEMANTIC_PARENTS,
    INLINE_TAGS: INLINE_TAGS,
    MIN_TEXT_LENGTH: MIN_TEXT_LENGTH,
  };

  // Node.js / Jest
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  // Browser (Chrome extension content script)
  if (typeof window !== 'undefined') {
    window.SpoilerAlerter = api;
  }
})(typeof module !== 'undefined' ? module : {});
