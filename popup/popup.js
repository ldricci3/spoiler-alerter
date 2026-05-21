// ── DOM Elements ──
const globalToggle = document.getElementById('globalToggle');
const showInput = document.getElementById('showInput');
const addBtn = document.getElementById('addBtn');
const showList = document.getElementById('showList');
const emptyState = document.getElementById('emptyState');
const blockedCount = document.getElementById('blockedCount');
const showCount = document.getElementById('showCount');

// ── State ──
let shows = [];
let enabled = true;

// ── Init ──
document.addEventListener('DOMContentLoaded', async () => {
  const data = await chrome.storage.sync.get({ shows: [], enabled: true });
  shows = data.shows;
  enabled = data.enabled;
  globalToggle.checked = enabled;
  renderShows();
  fetchBlockedCount();
});

// ── Render Show List ──
function renderShows() {
  // Remove existing show items (keep empty state)
  showList.querySelectorAll('.show-item').forEach(el => el.remove());

  showCount.textContent = shows.length;

  if (shows.length === 0) {
    emptyState.style.display = 'block';
    return;
  }

  emptyState.style.display = 'none';

  shows.forEach((show, index) => {
    const item = document.createElement('div');
    item.className = 'show-item';
    item.innerHTML = `
      <span class="show-name" title="${escapeHtml(show)}">${escapeHtml(show)}</span>
      <button class="delete-btn" data-index="${index}" title="Remove">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <line x1="3" y1="3" x2="11" y2="11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
          <line x1="11" y1="3" x2="3" y2="11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
        </svg>
      </button>
    `;
    showList.appendChild(item);
  });
}

// ── Add Show ──
function addShow() {
  const name = showInput.value.trim();
  if (!name) return;

  // Check for duplicates (case-insensitive)
  if (shows.some(s => s.toLowerCase() === name.toLowerCase())) {
    showInput.value = '';
    showInput.focus();
    return;
  }

  shows.push(name);
  save();
  showInput.value = '';
  showInput.focus();
  renderShows();
}

addBtn.addEventListener('click', addShow);
showInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addShow();
});

// ── Delete Show ──
showList.addEventListener('click', (e) => {
  const btn = e.target.closest('.delete-btn');
  if (!btn) return;

  const index = parseInt(btn.dataset.index, 10);
  shows.splice(index, 1);
  save();
  renderShows();
});

// ── Global Toggle ──
globalToggle.addEventListener('change', () => {
  enabled = globalToggle.checked;
  save();
});

// ── Save to Storage ──
function save() {
  chrome.storage.sync.set({ shows, enabled });
}

// ── Get Blocked Count from Content Script ──
async function fetchBlockedCount() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;

    const response = await chrome.tabs.sendMessage(tab.id, { type: 'GET_BLOCKED_COUNT' });
    if (response?.count !== undefined) {
      blockedCount.textContent = response.count;
    }
  } catch {
    // Content script not loaded on this page (e.g., chrome:// pages)
    blockedCount.textContent = '–';
  }
}

// ── Util ──
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
