# Bloomies — Blog Hosting + Adsterra Monetization Guide

This guide walks through the whole path from “game files on my PC” to “playable game
embedded on my blog with ads running around it”, using only free services.

There are two independent pieces. Keep them separate:

| Piece | Where it lives | What goes there |
|---|---|---|
| **The game** | A static HTTPS host (Netlify Drop, GitHub Pages, or itch.io) — loaded in an `<iframe>` on the blog post | `bloomies-itch.zip` / contents of `dist-itch/` (no SDKs, no ad code) |
| **The ads & article** | Your blog page itself (Blogger, WordPress, or static HTML) | Post text, the iframe embed snippet, and **Adsterra codes outside the iframe** |

> ⚠️ **Never put Adsterra code inside the game iframe or inside the game build.**
> Adsterra explicitly rejects traffic and ad impressions generated inside iframes. Ads
> must load on the top-level blog page — around the game, never wrapping it or sitting
> inside its frame.

---

## Part 1 — Pick your blog platform and prepare it for Adsterra review

Adsterra approves sites quickly (usually within minutes for clean sites), but the review
looks at what your site will look like to visitors. Their network rejects websites that
are *“under construction, incomplete or with extremely limited audiences”*. Subdomains
are not required, and there is no published traffic minimum — but a blog with only one
embed and nothing else is the kind of thing that gets declined.

Before applying, make sure the blog looks like a real site:

- [ ] **At least 3–5 published posts with real, useful text** (600–1,000+ words each
      looks solid). Ideas:
      1. *Bloomies — how to play, flower evolution order, and tips to reach the Golden Lotus*
         (your main game page with the embedded game and ads)
      2. *Best free browser puzzle games to play in a coffee break* (mention Bloomies,
         link to the game page)
      3. *Daily Garden puzzles: why a shared daily seed makes a casual game more fun*
      4. *Cozy garden games: how merge puzzles work* (a simple explainer)
      5. *Behind Bloomies: building a cozy physics merge game for the browser*
- [ ] **About page** — who runs the blog, what it covers.
- [ ] **Contact page** — a real way to reach you (email or contact form).
- [ ] **Privacy Policy page** — must mention cookies, third-party advertising (Adsterra
      and its partners may use cookies / device identifiers to show ads), and the
      leaderboard data (optional nickname + anonymous game scores stored in a Google
      Sheet). A free privacy-policy generator can give you a starting template; edit it to
      fit your blog and ad partners.
- [ ] **Terms of Use / Disclaimer** (recommended) — especially if your articles are
      AI-assisted. Many platforms (and search engines) expect AI-generated or AI-assisted
      content to be disclosed accurately; never claim human-only authorship if it isn’t.
- [ ] **Clean navigation** — Home, Game / Play, Blog, About, Contact, Privacy. No empty
      menu items, no “coming soon” pages, no broken links, no visible lorem ipsum.
- [ ] **HTTPS** — all three platforms below give HTTPS by default. Do not apply with a
      plain `http://` address.
- [ ] **Only original / legal content** — no pirated media, no adult content mixed with a
      general-audience game blog, no get-rich-quick / illegal pages. Adsterra bans illegal,
      infringing and inappropriate content, and bots, proxies, incentivised clicks and
      iframe traffic.

Platform notes:

- **Blogger / Blogspot** — free, HTTPS, custom domain optional. Best for Adsterra:
  add ad code via **Layout → Add a Gadget → HTML/JavaScript** (see Part 4). If you use a
  custom domain, apply to Adsterra with the custom domain (the one visitors actually see).
- **WordPress** — the **self-hosted** version (wordpress.org, on free hosting or cheap
  shared hosting) allows arbitrary scripts/ads. **WordPress.com free/personal plans do
  not allow third-party ad code** — you’d need a Business plan or higher. If you don’t
  already have hosting, Blogger or static HTML is simpler.
- **Static HTML** (GitHub Pages, Netlify, Cloudflare Pages) — you paste the Adsterra codes
  straight into the HTML pages. Full control, zero platform quirks, free HTTPS.

---

## Part 2 — Host the game files (static HTTPS host)

The blog iframe needs a public HTTPS address that serves the **neutral build**:
the contents of `dist-itch/` (identical to the files inside `bloomies-itch.zip`). It has
no portal SDKs and loads `config.js`, so it works anywhere and can use the shared
leaderboard.

### Current host

The game now runs on Cloudflare Workers Static Assets:
`https://bloomies.mustacreations.workers.dev/`
(deployed from the repo via `wrangler.jsonc`; see the deploy settings in
`wrangler.jsonc`). The options below are alternative hosts you can still use.

### Option A — Netlify Drop (alternative, ~2 minutes)

1. Make sure `bloomies-itch.zip` is freshly built (`npm run build:all` in the project —
   `bloomies-itch.zip` and `dist-itch/` are both regenerated).
2. Unzip `bloomies-itch.zip` into a folder, e.g. `bloomies-game/`. You should see
   `index.html`, `config.js`, `assets/`, `fonts/`, `icons/` directly inside it.
3. Go to <https://app.netlify.com/drop> and drag the **folder** `bloomies-game` onto the
   drop zone.
4. Netlify gives you an HTTPS URL such as `https://random-name-123.netlify.app/`.
   - Open it: the game should load with the clean title “Bloomies — Drop, Merge & Grow
     Your Garden” and no “CrazyGames” references.
   - Create a free Netlify account while the site is still on screen to **claim** it, so
     it stays online permanently and you can rename it (Site configuration → Change site
     name → e.g. `bloomies-game.netlify.app`).
5. To update the game later: drag the new `bloomies-game` folder onto the site’s
   **Deploys** page (Deploys → drag and drop).

### Option B — GitHub Pages (free, versioned)

1. Put the contents of `dist-itch/` at the root of a repository (e.g. branch `gh-pages`,
   or the `docs/` folder of your main branch).
2. Repo → **Settings → Pages → Build and deployment → Deploy from a branch** → pick the
   branch/`docs` folder → Save.
3. After a minute your game is at `https://<your-username>.github.io/<repo-name>/`.
   The build uses relative paths (`./assets/…`), so it works from a sub-folder.
4. Update by pushing new files to that branch/folder.

### Option C — itch.io

You already have `https://mujtabausmani-7.itch.io/bloomies` live. Note that on itch.io
the game runs inside **itch’s own iframe player**, so:
- Do **not** use the itch player as the iframe source for your blog ad page if you want
  to keep ad traffic clean and the leaderboard easy to configure — use Option A/B so you
  control the URL and config.js.
- For the global leaderboard on the itch.io copy itself, set `leaderboardUrl` in
  `public/config.js`, run `npm run build:all`, and upload the new `bloomies-itch.zip`
  (see `LEADERBOARD_SETUP.md`, Step 4).

### Configure the shared leaderboard (optional at this stage)

Configure the endpoint in public/config.js before building. Query string overrides are disabled.

---

## Part 3 — Create an Adsterra publisher account

*Steps below reflect Adsterra’s publisher signup flow and help-center documentation at the
time of writing (December 2026). Adsterra occasionally tweaks labels and payout terms — if
a screen differs, follow the on-screen wording and check the Help Center.*

1. Go to <https://beta.publishers.adsterra.com/signup/> and create a **Publisher** account
   (email + password). Confirm the email link Adsterra sends you.
2. In the dashboard choose **Add website** (Websites → Add website):
   - **Website URL:** the public address visitors use — e.g.
     `https://yourblog.blogspot.com`, `https://yourdomain.com`, or
     `https://yourname.github.io/your-blog/`.
     Enter the domain/address only; you don’t need to add separate subdomains.
   - **Category:** pick the closest fit (e.g. *Games*, *Entertainment* or *Blog*).
   - **Adult ads:** leave **off** unless your site is genuinely an adult site. Turning adult
     ads on by mistake puts adult creatives on a family-friendly game page and can get the
     site rejected or banned.
   - Tick the **ad units** you want to start with (offer formats are chosen here; you can
     also create more units later from the dashboard).
3. Submit and wait for review. Approval is often a matter of minutes for a complete site;
   it can take longer if the site is very new or has thin content. If it’s declined,
   Adsterra usually says why — usually it’s “under construction / incomplete / limited
   content”, which you fix by adding genuine posts and pages, then re-apply.
4. Once approved, open each ad unit in the dashboard to get its **code snippet**
   (the “Get code” / “Copy code” button). Keep each snippet labelled (e.g. “Top 300×250”,
   “Social Bar”, “Popunder”) so you know where it goes.
5. **Payment details:** fill in your payout method and tax/payment information in the
   account settings. Wire and Local Bank Transfer need KYC verification. Payouts are
   processed **twice a month (around the 1st–2nd and 16th–17th)** with a **two-week
   holding period** after the payout request. Minimum payout thresholds (check your
   dashboard for current values):
   - WebMoney / Paxum: **$5**
   - PayPal (via Hyperwallet): **$25**
   - Local Bank Transfer: **$25** (KYC required)
   - Wire Transfer: **$1,000** (KYC required)

> **ads.txt:** Adsterra does not provide an `ads.txt` file for its publishers and does not
> require one from them. You don’t need to create one for Adsterra. (If you later add other
> ad networks, follow each network’s own `ads.txt` instructions.)

---

## Part 4 — Ad formats and where each code goes

Adsterra offers several formats. For a small game blog, **two to four well-placed units**
are plenty — stacking everything tends to hurt bounce rates and can trip quality review.

| Format | How it behaves | Where its code goes |
|---|---|---|
| **Display Banner** | Fixed-size static image/text banner. Sizes: 160×300, 160×600, 300×250, 320×50, 728×90, 468×60. **Not responsive** — pick sizes for the layout (e.g. 728×90 for desktop, 320×50 for phones, or one 300×250 that fits both). In `blog/bloomies-embed.html` the mobile/desktop banner pair uses CSS to show only the right one. | Anywhere in the page `<body>` — post content, below the header, above/below the game. |
| **Native Banner** | Native ad that can be styled to blend with the page. | Anywhere in the `<body>`. |
| **Social Bar** | In-page push-style bar / chat bubbles / icons. Good reach, works on iOS and is less affected by ad-blockers. Historically attractive publisher payouts (roughly 75% CPA / 20% CPM / 5% CPC split). | **Once**, right before the closing `</body>` of the blog theme (or a gadget that renders on every page). |
| **Popunder** | Opens an ad in a new tab behind the current tab. | **Once**, right before the closing `</head>` of the blog theme. |
| **Smartlink** | A single direct-link URL that monetizes clicks with an optimized offer. | Use sparingly — e.g. a “More free games” text link. Never disguise it as a game button or make it look like part of the game UI. |
| **Interstitial** | Full-page ad shown between page views. | Only if available for your site; can be intrusive on the page where the game is embedded — usually not worth it on the game page. |

**Rules of thumb**

- Paste the code **exactly** as Adsterra gives it — no edits to URLs, keys or `<script>` tags.
- **Never paste the same banner or native code twice on one page** — duplicate units cause
  errors or blank ads.
- Keep the **Popunder** and **Social Bar** once per blog (theme-level), not once per post.
  If your theme already prints them on every page, do not also paste them into a post.
- Keep ads **outside the game iframe** and away from game controls so nobody clicks an ad
  by accident while trying to drop a flower.
- After adding code, always check the live page in a normal (non-logged-in, ad-blocker
  disabled) browser window. If you want to verify the code is present, use **View Page
  Source** and search for the Adsterra domain/key from your snippet.

---

## Part 5 — Platform-by-platform: where to paste the codes

### Blogger / Blogspot

**Live setup on bloomiesgarden.blogspot.com:** `blog/garden-widget.html` is installed as
an HTML/JavaScript gadget in the theme. It adds the top nav, the cookie/ads consent bar
and all Adsterra banner slots:

| Placement (`UNITS` name) | Where it shows | Size |
|---|---|---|
| `gameTop` | Above the game on the home overlay and Play page (after a round starts) | 320×50 |
| `gameBottom` | Play page, right below the game buttons (after consent, when scrolled into view) | 320×50 |
| `postMid` | Every blog post, before its second section heading | 300×250 |
| `postEnd` | Every blog post, at the end of the article | 320×50 |

`gameTop` uses the existing Adsterra banner unit. The other three are built but stay
off until each gets **its own new Adsterra Display Banner unit** added to the
`UNITS` block at the top of the widget (paste the unit key into `key`, and if its
script URL uses a different domain/path than `https://bauval.org/22/`, put that prefix
into `base`). Never reuse one banner code in two placements
(duplicate units on one page can error or stay blank). Only blog posts get the
in-article placements; About, Contact, Privacy and the home overlay do not add extras.

The older per-post workflow below still works if you prefer pasting codes by hand:

**A. Banners and Native units inside the game post**

1. Blogger dashboard → **Posts → New post** (or edit your game page).
2. Write the article normally.
3. Switch the editor to **HTML view** (the `<>` / pencil-menu toggle).
4. Paste the game embed block from `blog/bloomies-embed.html` (see Part 6) and paste each
   Adsterra banner/native code where the `<!-- ADSTERRA … CODE GOES HERE -->` comments are.
5. Switch back to Compose view to preview, then **Publish** and open the live page.

**B. Site-wide units (Social Bar, Popunder, sidebar banners) via Layout gadgets**

1. Blogger dashboard → **Layout**.
2. Click **Add a Gadget** in the area where you want it (e.g. the sidebar, or below the
   post area for a footer unit).
3. Choose **HTML/JavaScript**.
4. Give it a title (optional), paste the Adsterra code in **Content**, click **Save**.
5. Back in Layout, drag the gadget to the position you want.
6. **Social Bar:** add it as a gadget, or (only if you’re comfortable editing theme XML)
   *Theme → Edit HTML* and paste the code immediately before `</body>`. Gadget is safer —
   Blogger themes are XML and raw `&` / `<` characters inside scripts can break the template.
7. **Popunder:** add it inside a theme edit just before `</head>`, or — because Blogger
   doesn’t have a “head gadget” — use **Theme → Edit HTML** with a backup first
   (*Theme → Backup*). If the theme refuses to save after pasting, restore the backup and
   instead add the popunder code into a single HTML/JavaScript gadget; Adsterra code loads
   wherever the script executes, and “once per page” is what matters.

> Blogger sometimes reformats pasted post HTML. If the embed’s optional
> `<script>` block (`bloomiesFullscreen`) causes trouble, delete that block — the iframe
> still renders and the “Open in a new tab” link still works. For extra safety keep a
> **backup** via Theme → Backup before editing theme HTML.

### WordPress (self-hosted)

You need administrator access and a theme that lets you edit `header.php` / `footer.php`
(or use a free plugin such as “WPCode” / “Insert Headers and Footers”, which lets you add
code to `<head>` and before `</body>` without touching theme files). A child theme or the
plugin approach survives theme updates.

**A. Popunder (before `</head>`) and Social Bar (before `</body>`)**

- Plugin route (recommended): install **WPCode** (or similar) → create a new snippet →
  type “HTML/JavaScript” / “Header” for the popunder (set location: Site Wide Header) and
  another for before `</body>` (Site Wide Footer) → paste the Adsterra code → set to
  “Auto Insert” → Active → Save.
- Theme editor route: **Appearance → Theme Editor → `header.php`** → paste the popunder
  code just before `</head>`; **`footer.php`** → paste the Social Bar code just before
  `</body>`; **Update File**. (Better: use a child theme so updates don’t wipe it.)

**B. Banners and Native units**

- **Inside the game article:** edit the post → add a **Custom HTML** block → paste the
  embed block from `blog/bloomies-embed.html` with your Adsterra codes in the marked
  places → Update.
- **Sidebar / footer / any widget area:** **Appearance → Widgets** → add a **Custom HTML**
  widget → paste the Adsterra code → Save. (Or Appearance → Theme Editor → `sidebar.php`
  / footer template, if you prefer editing files — the Custom HTML widget is safer.)

> Remember: the WordPress.com free/personal plan does not allow third-party ad scripts.
> This section is for self-hosted WordPress (WordPress.org).

### Static HTML (GitHub Pages / Netlify / Cloudflare Pages)

For a plain hand-written blog/site you control every byte:

- **Popunder** → paste once right before `</head>` on your pages (if your static site
  generator supports includes/layouts, put it in the shared layout so it appears once per
  page).
- **Social Bar** → paste once right before `</body>`.
- **Banners / Native** → paste anywhere inside `<body>` where you want them (for example
  in the top banner slot and bottom banner slot of the embed snippet).
- Never repeat the same banner/native code twice on the same page.

---

## Part 6 — Embed the game on your blog page

Ready-to-paste snippet: **`blog/bloomies-embed.html`**. It contains an HTML comment
explaining the steps, the embed markup, and an ad-slot wrapper. Only the part between
`PASTE FROM HERE` and `PASTE TO HERE` goes into the post.

1. Open `blog/bloomies-embed.html` in a text editor.
2. Replace every `__BLOOMIES_GAME_URL__` with your hosted game URL. Keep the trailing
   slash. Examples:
   - `https://bloomies-game.netlify.app/`
     (enables the shared leaderboard via query parameter)
3. Choose the ad slots:
   - **Simplest:** paste a **300×250** Adsterra banner code into the top slot and another
     300×250 (or native) unit into the bottom slot. Remember not to use the exact same
     banner code twice — create/choose two different units in Adsterra.
   - **Responsive pair (optional):** instead of the top slot, use the commented-out
     desktop/mobile pair: a **728×90** code in `.bloomies-ad-desktop` and a **320×50** code
     in `.bloomies-ad-mobile`. The snippet hides whichever doesn’t fit the screen. (The ads
     are still loaded on both; Adsterra units are fixed-size so this is the standard way to
     serve different banner sizes to phones and desktops.)
4. Leave the comment telling you **not** to paste Social Bar / Popunder code inside the
   iframe wrapper — those live in the blog theme (Part 5).
5. Paste the block into your post as described in Part 5 for your platform.
6. Publish and test on a phone and a desktop:
   - The game stage is **910 px tall** on desktop and scales with the viewport width on
     phones, so the pot, power-up dock and buttons are all visible inside the iframe
     without inner scrolling, and it fits a 360 px phone and a desktop blog column
     without horizontal scrolling. The embed is therefore a tall portrait block — place
     ads above and below it, not squeezed beside it.
   - **Play Bloomies full screen** expands the stage to fullscreen (falls back to opening
     the game in a new tab if the browser blocks it).
   - Inside the iframe, **“Open in a new tab”** opens the game directly — that direct page
     has no ads around it, which is fine, and its leaderboard still works.
   - If you change the aspect ratio or add sidebars later, re-check that the iframe stays
     inside the post column on a 360 px wide screen.

> **Why not paste the built `index.html` directly into the post?** Because Adsterra traffic
> from iframes is not allowed and the game build must stay ad-free. Keeping the game on
> its own HTTPS URL in an iframe is what keeps your Adsterra account safe and lets you
> update the game (new build, leaderboard URL) without editing every blog post.

---

## Part 7 — Compliance and healthy monetization

Adsterra’s publisher rules that matter most for this setup:

- **No iframe traffic for ads.** Ad impressions/clicks must come from the top-level blog
  page. Never load Adsterra code inside the game iframe, and never put the game build’s
  iframe inside an ad unit.
- **No bots, proxies, click farms, or incentivised traffic.** Don’t offer coins, rewards or
  entries into a giveaway in exchange for ad clicks. Don’t buy cheap “visitor” traffic to
  your blog to inflate impressions.
- **Your own clicks don’t count** (and repeated self-clicking can get the account banned).
  Testing the page by viewing it is fine; don’t click the ads.
- **No illegal, infringing or inappropriate content** on pages showing the ads.
- **Keep it clean and navigable:** ads should not cover the game controls, look like game
  buttons, or auto-redirect the visitor away from the game when they try to play.
  Popunder + Social Bar + several banners on one page is usually too aggressive; check
  how it feels on a phone.
- **Traffic reality check:** blog ads pay by impressions/clicks (CPM/CPC/CPA). A brand-new
  blog with a handful of visitors a day will earn very little at first; ad income grows
  with consistent articles and organic search/social traffic. Treat Adsterra as one small
  revenue stream alongside portals like CrazyGames/itch.io, not as an overnight payout.
- **Disclose AI where required.** If your blog posts or the game were created with AI
  assistance, keep that disclosure accurate on the blog and on portal pages (itch.io’s
  disclosure is already published — don’t change it to claim otherwise).
- **Payouts/KYC:** keep your Adsterra account details and tax info accurate; payouts are
  held for two weeks and sent around the 1st–2nd and 16th–17th of the month. Minimums
  vary by method (see Part 3).

---

## Part 8 — Launch checklist

**Game hosting**
- [ ] `npm run build:all` ran successfully; `bloomies-itch.zip` / `dist-itch/` are fresh
      (clean title with `—`, no BOM, no CrazyGames/Poki SDK).
- [ ] Game uploaded to Netlify Drop / GitHub Pages; URL opens over HTTPS and shows the game
      title screen.
- [ ] (Optional) Shared leaderboard configured — either `leaderboardUrl` in the hosted
      `config.js`. Play one Classic run and
      see “Posted! Global rank #N”.

**Blog before applying to Adsterra**
- [ ] 3–5 real posts published; game page written with an intro, how-to-play and tips.
- [ ] About, Contact, Privacy Policy (+ Terms/Disclaimer) pages live.
- [ ] No broken links, no placeholder text, HTTPS working.

**Adsterra**
- [ ] Publisher account created and email confirmed.
- [ ] Website added with the public address, correct category, adult ads off.
- [ ] Site approved; ad units created and their snippets saved with labels.
- [ ] Banner/native units pasted in the post via HTML view / Custom HTML block.
- [ ] Social Bar and Popunder (if used) added **once** in the theme/gadget — not in posts,
      not in the iframe.
- [ ] Live page checked on desktop and mobile (no horizontal scroll, game playable, ads
      visible, layout not broken).
- [ ] Payment method + tax/KYC info filled in.

**After launch**
- [ ] Check the Adsterra dashboard after 24–48 hours to confirm impressions are being
      recorded on the game page.
- [ ] Check the Google Sheet leaderboard occasionally; remove spam/offensive names.
- [ ] Keep publishing 1–2 posts a week; link to the game page from each new article.
- [ ] Re-upload `bloomies-itch.zip` to itch.io with the regenerated clean build (fixes the
      old corrupted title in the previous upload).
