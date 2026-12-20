# Blogger setup checklist for Bloomies

This folder has every page and post already written as HTML you can paste into
Blogger (or WordPress). Placeholders to replace before publishing:

- `__YOUR_EMAIL__` -> your contact email
- `__YOUR_NAME__` -> your name / studio name
- `__BLOG_URL__` -> your blog address (e.g. https://bloomiesgarden.blogspot.com)

## 1. Create the blog

1. Go to https://www.blogger.com and sign in with your Google account.
2. Click **Create new blog**.
3. Title: `Bloomies Garden` (or any name you like).
4. Address: something like `bloomiesgarden` (blogspot.com is fine; a custom
   domain is optional).
5. Choose any theme you like, then `Create blog`.

## 2. Create the four pages

Blogger: left menu -> **Pages** -> **New page**. Switch the editor from
*Compose* to *HTML view* (pencil icon / three-dot menu), paste the file, and
**Publish** (or Save, for drafts).

| Page | File | Notes |
| --- | --- | --- |
| Play Bloomies | `home-play.html` | The game embed. Also link it from the blog's main menu. |
| About | `about.html` | Who runs the blog. |
| Contact | `contact.html` | Email + what to expect. |
| Privacy Policy | `privacy-policy.html` | Required by Adsterra and most ad networks. |

Tip: in Blogger, `Layout` -> `Pages` gadget puts those pages in the blog menu.

## 3. Publish the first four posts

Blogger: **Posts** -> **New post**, switch to HTML view, paste the file,
add a title, and publish.

1. `post-1-how-to-play.html`
2. `post-2-flower-guide.html`
3. `post-3-tips.html`
4. `post-4-daily-challenge.html`

On the how-to-play post, replace the `__BLOOMIES_GAME_URL__` marker with the
hosted game URL (currently `https://fastidious-figolla-020dd3.netlify.app/`),
or paste the full embed block from `home-play.html`.

## 4. Before applying to Adsterra

- All four pages and at least three posts are public.
- The game loads and is playable on the blog.
- The Privacy Policy page mentions ads and cookies.
- No placeholder text like `__YOUR_EMAIL__` is left on any page.
- Optional but recommended: submit the blog to Google Search Console.

## 5. After Adsterra approval

Paste the ad codes exactly where the comments in `home-play.html` say
(`ADSTERRA TOP BANNER CODE GOES HERE`, etc.) and add the Social Bar once in the
theme footer. Details are in `BLOG_ADSTERRA_GUIDE.md` in the `blog/` folder.
