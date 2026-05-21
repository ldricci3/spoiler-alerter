// ── Spoiler Alerter — Content Script ──
// Uses core/scanner.js (loaded first via manifest.json content_scripts)

(function () {
  'use strict';

  var SA = window.SpoilerAlerter;

  var PROCESSED_ATTR = 'data-spoiler-alerter';
  var SCAN_DEBOUNCE_MS = 300;

  var shows = [];
  var enabled = true;
  var blockedCount = 0;
  var scanTimer = null;

  // ── Init ──
  async function init() {
    var data = await chrome.storage.sync.get({ shows: [], enabled: true });
    shows = data.shows;
    enabled = data.enabled;

    if (enabled && shows.length > 0) {
      scanPage();
    }

    observeMutations();
    listenForMessages();
    listenForStorageChanges();
  }

  // ── Scan the page for spoilers ──
  function scanPage() {
    if (!enabled || shows.length === 0) return;

    var regex = SA.buildShowRegex(shows);
    if (!regex) return;

    var walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: function (node) {
          var parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (SA.shouldSkipElement(parent, PROCESSED_ATTR)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    var matches = [];
    var node;

    while ((node = walker.nextNode())) {
      if (SA.scanTextNode(node, regex)) {
        var target = SA.findSemanticParent(node);
        if (target && !target.hasAttribute(PROCESSED_ATTR)) {
          matches.push(target);
          target.setAttribute(PROCESSED_ATTR, 'pending');
        }
      }
    }

    // Apply blur to matched elements
    matches.forEach(function (el) {
      if (el.getAttribute(PROCESSED_ATTR) === 'blurred') return;
      blurElement(el);
    });

    updateBadge();
  }

  // ── Apply blur to an element ──
  function blurElement(el) {
    el.setAttribute(PROCESSED_ATTR, 'blurred');

    // Wrap in a container to handle positioning
    var wrapper = document.createElement('div');
    wrapper.className = 'spoiler-alerter-wrapper';

    // Copy the element's display style to maintain layout
    var computed = getComputedStyle(el);
    var display = computed.display;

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
    var overlay = document.createElement('div');
    overlay.className = 'spoiler-alerter-overlay';
    overlay.innerHTML =
      '<div class="spoiler-alerter-overlay-content">' +
        '<span class="spoiler-alerter-icon">⚠️</span>' +
        '<span class="spoiler-alerter-text">Possible spoiler</span>' +
        '<button class="spoiler-alerter-reveal">Click to reveal</button>' +
      '</div>';

    wrapper.appendChild(overlay);

    // Click to reveal
    overlay.addEventListener('click', function (e) {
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

    setTimeout(function () {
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
    document.querySelectorAll('.spoiler-alerter-wrapper').forEach(function (wrapper) {
      var el = wrapper.querySelector('[' + PROCESSED_ATTR + ']');
      var overlay = wrapper.querySelector('.spoiler-alerter-overlay');

      if (el) {
        el.classList.remove('spoiler-alerter-blurred', 'spoiler-alerter-revealing');
        el.removeAttribute(PROCESSED_ATTR);
        wrapper.parentNode.insertBefore(el, wrapper);
      }
      wrapper.remove();
    });

    // Also clean up any elements that were processed but not wrapped
    document.querySelectorAll('[' + PROCESSED_ATTR + ']').forEach(function (el) {
      el.classList.remove('spoiler-alerter-blurred', 'spoiler-alerter-revealing');
      el.removeAttribute(PROCESSED_ATTR);
    });

    blockedCount = 0;
    updateBadge();
  }

  // ── MutationObserver for dynamic content ──
  function observeMutations() {
    var observer = new MutationObserver(function (mutations) {
      var hasNewNodes = false;

      for (var i = 0; i < mutations.length; i++) {
        var mutation = mutations[i];
        if (mutation.addedNodes.length > 0) {
          for (var j = 0; j < mutation.addedNodes.length; j++) {
            var node = mutation.addedNodes[j];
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
    scanTimer = setTimeout(function () {
      scanPage();
    }, SCAN_DEBOUNCE_MS);
  }

  // ── Listen for messages from popup ──
  function listenForMessages() {
    chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
      if (message.type === 'GET_BLOCKED_COUNT') {
        sendResponse({ count: blockedCount });
        return true;
      }
    });
  }

  // ── Listen for storage changes ──
  function listenForStorageChanges() {
    chrome.storage.onChanged.addListener(function (changes, area) {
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
    } catch (e) {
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
