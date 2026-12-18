# Ink Vault Hub

**Markdown-first visual hub for Comics, Manga, and Books in Obsidian** — with Editorial Showcase, Series Gap Tracker, Reading Goals, Curated Lists & Reading Orders, Characters/Variants + Graph View Presets, Analytics v2, Reading Wrapped, Variant Covers, and optional metadata APIs.

> 🇧🇷 **Prefere ler em Português?** Veja o [README.pt-BR.md](./README.pt-BR.md).

---

## Philosophy

- **100% Markdown-first & local ownership:** every work is a clean `.md` note with canonical YAML frontmatter (`type: obra`), fully compatible with Obsidian Properties, Dataview, and plain-text tools. No proprietary database.
- **Stable folder structure:** organize notes by type (`Acervo/HQs`, `Acervo/Mangás`, `Acervo/Livros`), series, or flat — ownership and reading statuses live in YAML, so you never have to move files around.
- **Offline-first & zero mandatory keys:** works 100% manually/offline. Optional free APIs (Google Books, BrasilAPI ISBN, AniList, Jikan, Open Library, Metron, Comic Vine) only speed up cataloging and cover downloads, and API keys stay strictly inside your local `data.json` (excluded from Git and omitted from backups by default).
- **Bilingual (`PT-BR` / `English`) & multi-currency (`BRL`, `USD`, `EUR`):** automatic detection from Obsidian's language or manual override in Settings.

---

## Core Features

### 1. Editorial Showcase (`Vitrine` / `Showcase`)
- **Interactive Spotlight Hero** with shared or per-work banners and quick KPI cards.
- **Reading Progress & Goals:** monthly/yearly page & title goals, monthly bar chart with personal record, **Daily Reading Heatmap**, and **Longest Streak**.
- **Multi-Column Currently Reading Shelf:** cleanly distinguishes works actively in progress (`paginaAtual > 0`) from your active reading pile (`0%`).
- **TBR Reading Queue & Random Picker:** owned & unread queue with a 1-click randomizer.
- **Logistics Radar:** Tracking (**In Transit** & **Pre-Orders** with expected dates and 1-click *Arrived!* action), **Release Dates**, **Purchase History**, **Smart Wishlist** (*Released*, *Planned*, *On Sale*, *Subscriptions*), and **Subscriptions Dashboard** (`Assinaturas/*.md` with installments & received volume tracker).
- **Top 5 Podium & 4×3 Hall of Fame.**

### 2. Full-Width Library (`Biblioteca` / `Library`)
- **3 view modes:** 2:3 full-bleed Posters, Horizontal Cards, and Compact List.
- **2-Level Dynamic Dock:** Work Type (`Comics`, `Manga`, `Books`, `Light Novel`, `Graphic Novel`, `Artbook`) → Publisher / Imprint (`DC`, `Marvel`, `Panini`, `JBC`, `Pipoca & Nanquim`, `Image`, etc.), hiding empty categories automatically (`+N` to reveal).
- **Dynamic Atmospheric Theme:** subtly adapts the UI accent (with automatic WCAG contrast) to the selected publisher or work type (can be disabled in Settings).
- **Advanced Filters & Internal History:** filter by ownership, reading status, format, media, creator, character, series, favorites, unreviewed, variant covers, missing covers, or minimum rating; navigate back/forward with `Alt+←` / `Alt+→` or side mouse buttons.

### 3. Studio Modal, Live Notebook & Variant Covers
- **Locked View Mode by default** (editorial showcase showing only filled fields) vs. **Edit Mode** unlocked on demand.
- **0–5 Star Rating (`0.5` steps)** directly from the KPI strip.
- **Inline Reading Log & Live Notebook:** log sessions (`📖`), memorable quotes (`💬`), and Markdown reviews (`📝`) natively inside each note.
- **Variant Covers Manager (`🎨 Covers`):** upload, drag & drop, paste (`Ctrl+V`), or download by URL into `assets/covers/variants/` non-destructively (with label, cover artist, and ratio/type), switch the active poster in 1 click, and browse all covers in a fullscreen carousel Lightbox (`← →`, `Esc`).
- **Shared Series Banners:** assign one hero banner for an entire series (with per-volume override), preserving older banner files locally without overwriting.
- **Digital Reader & Gallery:** open linked PDF/CBZ/EPUB files natively and browse shelf photos/extras in a fullscreen Lightbox.

### 4. Series, Sagas & Characters (`Séries` / `Series`)
- **Series Gap Tracker:** visual `1..N` volume grid highlighting Read, Reading, Owned, In Transit, Pre-Order, Wishlist, and Missing gaps — with Omnibus range support (`1-3`), dash/punctuation normalization, default `2+ works` filtering (with `+N single-vol` toggle), and 1-click **Hide series (`🙈`)** for loose/imported issues.
- **Sagas & Universes:** aggregates multi-series collections (`colecoes`).
- **Characters & Variants + Graph View Presets:** Base Character + Variant model (`Wonder Woman` ← `Wonder Woman (Absolute)`) linked via `[[wikilinks]]`, plus 1-click `.obsidian/graph.json` color presets (**By Publisher / Imprint** and **By Work Type**).

### 5. Curated Lists, Quick Triage, Analytics v2 & Reading Wrapped
- **Curated Lists (`Listas/*.md`):** Rankings (`#1/#2/#3`), Free Shelves, and **Reading Orders** with `###` arc dividers, Drag & Drop reordering, completion progress, and *Next in order* highlight.
- **Quick Triage (`Ctrl+P`):** Flashcard mode (`1–6` quick hotkeys) + Bulk Table (`Shift+Click`) with **Undo stack (`Ctrl+Z`)**.
- **Analytics v2:** 4 clickable tabs (Overview, Financial/Savings/Cost per Page/Pile of Shame, TBR Health & Rating Curve, Creator DNA) that cross-filter the Library.
- **Annual Reading Wrapped:** Steam Replay-style retrospective with `< Year >` + `All Time` selector, Top 5 podium, monthly timeline, creator leaders, records, and `.md` export.

### 6. 6-Tab Settings with Live Preview & Backup
- **General**, **Cards & Grid** (with **Live Card Preview** rendered from a real work in your vault), **Library** (folders, shared banners, hidden series, Graph View presets), **Integrations** (live connection tests), **Data & Backup** (sanitized JSON settings backup/restore without leaking API keys + CSV/JSON collection export), and **About**.

---

## Installation (BRAT — Recommended)

1. Install the **BRAT** community plugin in Obsidian.
2. Open **Settings → BRAT → Add Beta plugin**.
3. Paste the repository URL: `https://github.com/Lopezp51/ink-vault-hub`
4. Click **Add Plugin**, then enable **Ink Vault Hub** under **Settings → Community plugins**.

### Manual Installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest [GitHub Release](https://github.com/Lopezp51/ink-vault-hub/releases).
2. Copy them into `<your-vault>/.obsidian/plugins/ink-vault-hub/`.
3. Reload Obsidian and enable **Ink Vault Hub**.

---

## Development

```bash
npm ci
npm run typecheck
npm test
npm run build
```

- **Stack:** TypeScript 5, React 18, esbuild, Node native test runner (`node --test`).
- **Pure Data Layer (`src/data/`):** zero Obsidian runtime imports in domain logic, verified automatically by `tests/hygiene.test.mjs` and `tests/i18n.test.mjs`.

## License

MIT
