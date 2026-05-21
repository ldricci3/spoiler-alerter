// ── Spoiler Alerter — Service Worker ──

// Update badge when content script reports blocked count
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type === 'UPDATE_BADGE' && sender.tab?.id) {
    const count = message.count || 0;
    const tabId = sender.tab.id;

    if (count > 0) {
      chrome.action.setBadgeText({ text: String(count), tabId });
      chrome.action.setBadgeBackgroundColor({ color: '#7c3aed', tabId });
    } else {
      chrome.action.setBadgeText({ text: '', tabId });
    }
  }
});

// Clear badge when tab navigates
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') {
    chrome.action.setBadgeText({ text: '', tabId });
  }
});

// Clear badge when tab is removed
chrome.tabs.onRemoved.addListener((tabId) => {
  // Chrome handles cleanup, but be explicit
  chrome.action.setBadgeText({ text: '', tabId }).catch(() => {});
});
