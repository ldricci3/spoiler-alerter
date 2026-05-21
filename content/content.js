// ── Spoiler Alerter — Content Script ──

(function () {
  'use strict';

  const PROCESSED_ATTR = 'data-spoiler-alerter';
  const MIN_TEXT_LENGTH = 20;
  const SCAN_DEBOUNCE_MS = 300;

  let shows = [];
  let enabled = true;
  let blockedCount = 0;
  let scanTimer = null;

  // ── Elements to skip ──
  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'CANVAS', 'VIDEO', 'AUDIO',
    'IMG', 'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'CODE', 'PRE',
  ]);

  // ── Tags that are good blur boundaries ──
  const BLOCK_PARENTS = new Set([
    'P', 'LI', 'ARTICLE', 'BLOCKQUOTE', 'DIV', 'SECTION',
    'TD', 'TH', 'FIGCAPTION', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'SPAN', 'A',
  ]);

  // ── Init ──
  async function init() {
    const data = await chrome.storage.sync.get({ shows: [], enabled: true });
    shows = data.shows;
    enabled = data.enabled;

    if (enabled && shows.length > 0) {
      scanPage();
    }

    observeMutations();
    listenForMessages();
    listenForStorageChanges();
  }

  // ── Build keyword regex ──
  function buildRegex() {
    if (shows.length === 0) return null;

    const escaped = shows.map(s =>
      s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    );

    // Match whole words / phrases (word boundaries)
    return new RegExp(`\\b(${escaped.join('|')})\\b`, 'i');
  }

  // ── Find the best parent element to blur ──
  function findBlurTarget(textNode) {
    let el = textNode.parentElement;
    if (!el) return null;

    // Walk up to find a semantically meaningful container
    // but don't go too far (max 5 levels)
    let candidate = el;
    let depth = 0;

    while (el && depth < 5) {
      if (BLOCK_PARENTS.has(el.tagName)) {
        candidate = el;

        // For inline elements (SPAN, A), keep going up to find a block parent
        if (el.tagName === 'SPAN' || el.tagName === 'A') {
          el = el.parentElement;
          depth++;
          continue;
        }

        break;
      }
      el = el.parentElement;
      depth++;
    }

    // Don't blur if the element is too small or is the body
    if (!candidate || candidate === document.body || candidate === document.documentElement) {
      return null;
    }

    const text = candidate.textContent || '';
    if (text.trim().length < MIN_TEXT_LENGTH) {
      return null;
    }

    return candidate;
  }

  // ── Scan the page for spoilers ──
  function scanPage() {
    if (!enabled || shows.length === 0) return;

    const regex = buildRegex();
    if (!regex) return;

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          // Skip if parent is in skip list
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;

          // Skip already-processed or overlay elements
          if (parent.closest(`[${PROCESSED_ATTR}]`)) return NodeFilter.FILTER_REJECT;
          if (parent.closest('.spoiler-alerter-overlay')) return NodeFilter.FILTER_REJECT;

          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    const matches = [];
    let node;

    while ((node = walker.nextNode())) {
      if (regex.test(node.textContent)) {
        const target = findBlurTarget(node);
        if (target && !target.hasAttribute(PROCESSED_ATTR)) {
          matches.push(target);
          target.setAttribute(PROCESSED_ATTR, 'pending');
        }
      }
    }

    // Apply blur to matched elements
    matches.forEach(el => {
      if (el.getAttribute(PROCESSED_ATTR) === 'blurred') return;
      blurElement(el);
    });

    updateBadge();
  }

  // ── Apply blur to an element ──
  function blurElement(el) {
    el.setAttribute(PROCESSED_ATTR, 'blurred');

    // Wrap in a container to handle positioning
    const wrapper = document.createElement('div');
    wrapper.className = 'spoiler-alerter-wrapper';

    // Copy the element's display style to maintain layout
    const computed = getComputedStyle(el);
    const display = computed.display;

    if (display === 'inline' || display === 'inline-block') {
      wrapper.style.display = 'inline-block';
    } else if (display === 'list-item') {
      wrapper.style.display = 'list-item';
      wrapper.style.listStyleType = computed.listStyleType;
    }

    el.parentNode.insertBefore(wrapper, el);
    wrapper.appendChild(el);

    // Add blur to the element
    el.classList.add('spoiler-alerter-blurred');

    // Create overlay
    const overlay = document.createElement('div');
    overlay.className = 'spoiler-alerter-overlay';
    overlay.innerHTML = `
      <div class="spoiler-alerter-overlay-content">
        <span class="spoiler-alerter-icon">⚠️</span>
        <span class="spoiler-alerter-text">Possible spoiler</span>
        <button class="spoiler-alerter-reveal">Click to reveal</button>
      </div>
    `;

    wrapper.appendChild(overlay);

    // Click to reveal
    overlay.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      revealElement(wrapper, el, overlay);
    });

    blockedCount++;
  }

  // ── Reveal a blurred element ──
  function revealElement(wrapper, el, overlay) {
    el.classList.remove('spoiler-alerter-blurred');
    el.classList.add('spoiler-alerter-revealing');
    overlay.classList.add('spoiler-alerter-overlay-hiding');

    setTimeout(() => {
      overlay.remove();
      el.setAttribute(PROCESSED_ATTR, 'revealed');

      // Unwrap
      wrapper.parentNode.insertBefore(el, wrapper);
      wrapper.remove();

      el.classList.remove('spoiler-alerter-revealing');
      blockedCount = Math.max(0, blockedCount - 1);
      updateBadge();
    }, 300);
  }

  // ── Remove all blurs (when disabled or shows cleared) ──
  function removeAllBlurs() {
    document.querySelectorAll('.spoiler-alerter-wrapper').forEach(wrapper => {
      const el = wrapper.querySelector(`[${PROCESSED_ATTR}]`);
      const overlay = wrapper.querySelector('.spoiler-alerter-overlay');

      if (el) {
        el.classList.remove('spoiler-alerter-blurred', 'spoiler-alerter-revealing');
        el.removeAttribute(PROCESSED_ATTR);
        wrapper.parentNode.insertBefore(el, wrapper);
      }
      wrapper.remove();
    });

    // Also clean up any elements that were processed but not wrapped
    document.querySelectorAll(`[${PROCESSED_ATTR}]`).forEach(el => {
      el.classList.remove('spoiler-alerter-blurred', 'spoiler-alerter-revealing');
      el.removeAttribute(PROCESSED_ATTR);
    });

    blockedCount = 0;
    updateBadge();
  }

  // ── MutationObserver for dynamic content ──
  function observeMutations() {
    const observer = new MutationObserver((mutations) => {
      let hasNewNodes = false;

      for (const mutation of mutations) {
        if (mutation.addedNodes.length > 0) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE &&
                !node.classList?.contains('spoiler-alerter-wrapper') &&
                !node.classList?.contains('spoiler-alerter-overlay')) {
              hasNewNodes = true;
              break;
            }
          }
        }
        if (hasNewNodes) break;
      }

      if (hasNewNodes) {
        debouncedScan();
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  // ── Debounced scan ──
  function debouncedScan() {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(() => {
      scanPage();
    }, SCAN_DEBOUNCE_MS);
  }

  // ── Listen for messages from popup ──
  function listenForMessages() {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.type === 'GET_BLOCKED_COUNT') {
        sendResponse({ count: blockedCount });
        return true;
      }
    });
  }

  // ── Listen for storage changes ──
  function listenForStorageChanges() {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'sync') return;

      if (changes.shows) {
        shows = changes.shows.newValue || [];
      }
      if (changes.enabled) {
        enabled = changes.enabled.newValue;
      }

      // Re-process the page
      removeAllBlurs();
      if (enabled && shows.length > 0) {
        scanPage();
      }
    });
  }

  // ── Update badge via service worker ──
  function updateBadge() {
    try {
      chrome.runtime.sendMessage({
        type: 'UPDATE_BADGE',
        count: blockedCount,
      });
    } catch {
      // Extension context may be invalidated
    }
  }

  // ── Start ──
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
