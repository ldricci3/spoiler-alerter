# Spoiler Alerter 🛡️

A Chrome extension that protects you from TV show and movie spoilers while browsing the web.

## How it Works

1. Add shows or movies you're watching to your protection list
2. Browse the web normally — Reddit, Twitter/X, YouTube, articles, anywhere
3. Content mentioning your tracked shows is automatically blurred
4. Click any blurred content to reveal it when you're ready

## Features

- **Keyword-based detection** — scans page content for mentions of your tracked shows
- **Smart blur targeting** — blurs the containing paragraph/comment, not just the word
- **Click to reveal** — tap any blurred section to unblur it for the session
- **Dynamic content support** — catches spoilers in infinite scroll, AJAX-loaded content (Reddit, Twitter, etc.)
- **Badge counter** — shows how many spoilers were blocked on the current page
- **Synced across devices** — your show list syncs via Chrome sync
- **Global toggle** — quickly enable/disable without removing your show list

## Install (Developer Mode)

1. Clone this repo:
   ```
   git clone https://github.com/ldricci3/spoiler-alerter.git
   ```
2. Open Chrome and go to `chrome://extensions/`
3. Enable **Developer mode** (top right toggle)
4. Click **Load unpacked** and select the `spoiler-alerter` folder
5. Pin the extension to your toolbar

## Project Structure

```
spoiler-alerter/
├── manifest.json              # Extension manifest (V3)
├── popup/
│   ├── popup.html             # Extension popup UI
│   ├── popup.css              # Popup styles
│   └── popup.js               # Popup logic
├── content/
│   ├── content.js             # DOM scanner & blur logic
│   └── content.css            # Blur overlay styles
├── background/
│   └── service-worker.js      # Badge management
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

## Roadmap

- [ ] **BYOK AI classification** — plug in your own OpenAI/Anthropic/Gemini API key for context-aware spoiler detection
- [ ] **Season/episode tracking** — "I've watched through S3" so earlier content isn't flagged
- [ ] **IMDB data integration** — ingest show metadata for smarter spoiler context
- [ ] **Firefox support** — Manifest V3 compatible with Firefox
- [ ] **Site-specific optimizations** — better targeting for Reddit, Twitter, YouTube comment structures

## License

MIT
