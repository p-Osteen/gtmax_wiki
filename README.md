# GTMAX Wiki

Unofficial fan wiki of GTMAX (also written GT MAX or GT-MAX) 1:64 diecast releases: https://p-osteen.github.io/gtmax_wiki/

A static site with no server part: search, filters, a page for every release, a personal collection and wishlist kept in the visitor's browser, and offline use.

## Updating

Edit `data/releases.json` (photos go in `img/releases/<id>/`), then commit and push. GitHub Pages publishes the `main` branch by itself.
Before every commit a check runs on your computer: it stops the commit if the data has a problem, and rebuilds the card photos, link previews and pages.

Turn it on once per computer:

    git config core.hooksPath .githooks

Needs Node, and Python with Pillow (`pip install pillow`). Preview locally with `serve.bat`.
Do not edit `r/`, `models/`, `img/thumbs/`, `img/tiny/`, `img/og/` or `sitemap.xml` by hand: they are rebuilt. After changing a CSS or JavaScript file, raise `VERSION` in `sw.js`.

## Data

`{ updated, events: [...], releases: [...] }`. A release has:

- `sku`: GTMAX's own number (001, 002 …). `codes`: the codes shops and distributors use. `barcode`
- `id`: only needed when there is no `sku`
- `name`, `type` (Regular or Exclusive), `event` (needed for exclusives), `make`, `casting`
- `status` (announced, preorder or released; exclusives follow the dates of their event), `po_date`, `release_date` (`16/October/2026`, `November/2026` or `Q1/2027`)
- `limited`, `packaging`, `description`, `images`
- `check`: how well the release is known
  - `level`: `confirmed` (GTMAX announced it), `partial` (GTMAX product images exist, the rest comes from shops) or `unverified` (shops or collectors only)
  - `official`, `shops`, `unknown`: what GTMAX confirmed, what only shops say, and what nobody has announced
  - `unsure`: fields shown with “reported by shops” in the table (`sku`, `event`, `limited`, `release_date`)
  - `sources`: the pages it was read on

What was researched, and what was left out, is in `RESEARCH.md`.

Photos belong to GTMAX and their respective owners.
