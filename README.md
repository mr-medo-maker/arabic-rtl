<p align="center"><img src="media/icon.png" width="84" alt=""></p>

<h1 align="center">Arabic RTL</h1>

<p align="center"><b>Readable Arabic when it's mixed with English and numbers.</b><br>
Claude Code in VS Code · the Markdown preview · any website in Chrome, Brave and Firefox.</p>

<p align="center"><img src="docs/media/demo.gif" width="860" alt="Before and after: a Claude Code answer and a forum page, with mixed Arabic, English and numbers. One click on the ع button makes every line read right to left in the right order."></p>

<p align="center"><a href="docs/media/demo.mp4">Watch the 25-second demo (MP4)</a></p>

---

## The problem

Arabic text that contains English words and numbers often becomes unreadable on screen.
The text itself is fine; the *display order* is wrong:

| What you see | Why it happens |
|---|---|
| A line that starts with an English word (`React Native محتاج Node.js 20…`) flips to the left and reads backwards. | Browsers pick a paragraph's direction from its **first letter**, not from what most of it is written in. |
| `MacBook M2: 9.6 ث` shows up with the number on the wrong side, drifting away from its unit. | Unicode glues a number to the English word before it, so `ThinkPad T14: 14` becomes one left-to-right block. |
| Table cells, bullets and numbered lists read out of order, or the bullets disappear. | Each cell and item is judged separately, and lists get mirrored twice. |
| Code comments in Arabic turn the code block around. | Code blocks inherit the direction of the surrounding text. |

## What Arabic RTL does

- **Each paragraph, list item and table cell gets its own direction** from what it's actually written in: mostly Arabic means right-to-left, even if it starts with `npm`.
- **English runs are isolated**, so numbers stay next to the Arabic words they belong to.
- **Code blocks and inline code always stay left-to-right.**
- **Bullets and numbers stay visible** on the right side.
- **Copy & paste stays clean.** The fix is visual only. When you copy, you get exactly the original text, with no hidden characters.
- **English-only content is never touched.**
- **One click to switch it off** and see the original rendering.

## Supported languages

Direction comes from the letters themselves, so it works for every right-to-left script in Unicode:

- **Arabic script:** Arabic, Persian (Farsi, Dari), Urdu, Pashto, Kurdish (Sorani), Sindhi, Uyghur.
- **Hebrew script:** Hebrew, Yiddish.
- **Others:** Syriac, Dhivehi (Thaana), N'Ko.

It has been measured and tuned on Arabic. Persian and Urdu use the same letters and rules. Reports and
screenshots for the other languages are very welcome.

## VS Code: Claude Code panel and Markdown preview

[Install from the VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=mr-medo-maker.arabic-rtl) (or search *Arabic RTL* in the Extensions view), then reload the window. A small **ع** button appears at the end of the Claude Code header:

- **Orange:** Arabic RTL is on.
- **Gray:** natural view (Claude's own rendering).

It also works in the built-in **Markdown preview**.

**How it works, plainly:** VS Code doesn't let one extension style another extension's panel. So
Arabic RTL adds its display script to the Claude Code panel's files, between clearly marked lines.

- It re-applies itself automatically after every Claude Code update, then asks you to reload.
- Uninstalling the extension removes the script again.
- You can also run **Arabic RTL: Remove from Claude panel** from the Command Palette at any time.

**If a Claude Code update ever breaks the layout,** a built-in self-test catches it:

- the button gets a **red dot**;
- a short notice appears in the panel;
- VS Code also warns you if Claude changes the way its panel loads.

> Unofficial. Not affiliated with or endorsed by Anthropic. "Claude" is a trademark of Anthropic.

## Browsers: Chrome, Brave and Firefox

The same engine works on every website with Arabic in it:

- **The toolbar icon is the switch.** Orange means on, gray means off.
- **Each site remembers its own setting.**
- **Shortcut:** `Alt+Shift+A`.
- **No data leaves your browser.** No tracking, no network requests, no access to your browsing history.

| Browser | Install |
|---|---|
| **Firefox** | [Download arabic-rtl-firefox.xpi](https://github.com/mr-medo-maker/arabic-rtl/releases/latest/download/arabic-rtl-firefox.xpi) and click *Add*. It's signed by Mozilla and installs permanently. The Firefox Add-ons store listing is waiting for Mozilla's review. |
| **Chrome / Brave / Edge** | Not on the Chrome Web Store yet. [Download arabic-rtl-chrome.zip](https://github.com/mr-medo-maker/arabic-rtl/releases/latest/download/arabic-rtl-chrome.zip), unzip it, open `chrome://extensions`, turn on *Developer mode*, then *Load unpacked* → the unzipped folder. |

**The tool is not published yet to the Chrome Web Store** (it needs a paid developer account).
If you're willing to pay and publish it for everyone, you're very welcome to: please open an issue so
people can find it, and credit the original as the license requires.

## Build from source

```sh
npx @vscode/vsce package            # VS Code extension (.vsix)
./build-browser.sh                  # browser/ for Chrome & Brave, dist/firefox/ for Firefox
node test/measure.mjs               # reading-order measurement on a Claude-style answer
node test/browser-toggle.mjs        # browser extension: toggle, per-site memory, tabs in sync
node scripts/make-media.mjs         # re-render the demo video and screenshots
```

Layout:

| Path | What's in it |
|---|---|
| `media/engine.js` | The shared engine, used by both VS Code and the browsers. |
| `extension.js` | The VS Code side: injects the engine and re-applies it after updates. |
| `browser/` | The Manifest V3 browser extension. |
| `test/` | Sample pages and measurements. |

## License

MIT, with one extra condition: **attribution is required.** You can use it, change it and ship it.
But any fork, derivative or published build (including store uploads) must visibly credit and link
the original:

> Based on [Arabic RTL](https://github.com/mr-medo-maker/arabic-rtl) by mr-medo-maker

See [LICENSE](LICENSE).
