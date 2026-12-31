# ARCHIVES

A quiet personal space for writings and photographs.
This project is a collection of moments, thoughts, and frames —
captured slowly, without urgency or explanation.

**Original live site:** https://archives-suyash.netlify.app  
**Author:** Suyash Jaiswal

## What's new

The original HTML/CSS/JavaScript architecture and page URLs are preserved.
The 14 original photographs and three readings are migrated into `data/legacy.json`
without rewriting the captions or body text. Existing links such as
`writing.html?id=1` still work. The original images remain in `assets/images`.

- Photo-led sunset homepage, warm olive/terracotta palette, locally hosted typography, responsive navigation.
- Grid/large gallery, fullscreen viewer, keyboard navigation, collection filters, search.
- Motion page for video clips; reader-friendly typography, reading progress and next/previous readings.
- Gentle page crossfades, uniform 4:5 gallery previews, soft image decoding fades and reduced-motion support. Original photos are preserved; optimized WebP derivatives are in assets/previews. New uploaded photos automatically get a lightweight preview when browser conversion is supported. Full originals remain available in the viewer and for download.
- Owner-only Studio at `/admin/` for creating, editing, deleting, downloading, and featuring entries.
- Draft/public/private visibility and a server-backed archive shared across devices.
- Public site remains static with a read-only original-content fallback if live storage is down.

## One-time Netlify setup

Keep using the existing Netlify project. Link it to the original GitHub repository
(if it is already linked, keep the current connection). Deploy the reviewed branch or
merge the PR once satisfied.

The new `netlify.toml` configures `npm run build`, publishes `dist/`, and
deploys `netlify/functions/archive.mjs`. Node 22 and the pinned Netlify Blobs
dependency are configured. The functions directory is not published as static files.

In the existing Netlify project's **environment variables**, create these two
runtime/Functions-scope secrets (never commit the values):

- `ARCHIVES_ADMIN_PASSWORD`: a unique strong password, at least 16 characters.
- `ARCHIVES_SESSION_SECRET`: an independent random secret, at least 32 characters
  (e.g. generate 32 random bytes in a password manager or with `openssl rand -hex 32`).

Make them available in the production context. Use separate credentials for any
Deploy Preview you intend to use for testing. **Redeploy after adding or changing
the variables.** Studio is disabled until both valid secrets exist. No third-party
database account is necessary; Netlify Blobs provides the structured records and
binary storage as part of the existing Netlify project. Verify the storage usage
and current plan limits in Netlify; usage is not guaranteed unlimited or free.

Then open **https://archives-suyash.netlify.app/admin/** and sign in with the owner password.

1. Choose Photograph, Video clip, or Writing.
2. Choose/drop a file (or type the writing), add a title, and optionally add a caption, date, location and collection.
3. Choose Private to keep it owner-only, or Public to show it to visitors.
4. Choose Save draft to continue later, Save privately to keep it in Studio, or Publish entry to make a public entry visible.
5. Use All entries or the filters to edit, download an original, or delete a new entry. A public entry can be made private again by editing its visibility. Existing historic public source files cannot be made private retroactively.

No GitHub edits or redeploys are needed for routine publishing. The Studio sends files to the server; uploaded originals and generated previews reside in Netlify Blobs, and the public page reads the current published records.

### Media limits and backups

- Photographs: JPEG, PNG, WebP, GIF, AVIF; at most 12 MB each.
- Clips: MP4, WebM, MOV, M4V; at most 40 MB each. MP4/H.264 is recommended for
  playback compatibility. Uploads are chunked (3 MB parts). Clips use byte-range
  serving; some browsers may require the full-clip fallback in the viewer.
- New original bytes are stored in the Netlify Blobs site-wide store
  `archives-content-v2`, not committed to public GitHub. Original bytes can be
  downloaded from Studio. Keep separate backups of irreplaceable media. Public
  files retain their original metadata, which can include camera/location data.
- Legacy files and writings were already publicly available in the public repo.
  Studio can hide or restore the old entries, but cannot retroactively make
  historic public source/assets private. Newly uploaded private media is guarded
  by the authenticated server endpoint.
- Netlify site-wide Blobs stores may be shared across deploy contexts. Do not
  publish real private data into an unreviewed deploy-preview branch. Use a
  separate test site/storage or test with disposable data.
- Connect uses Netlify Forms for private visitor notes (`visitor-note`).
  Enable Forms detection in the project dashboard, then redeploy. In
  Forms → Submission notifications, create an email notification for
  `visitor-note` using the owner's recipient address. Confirm the address if
  Netlify requests it. Only verified submissions generate notifications.
  The site no longer publishes or stores new notes in browser localStorage.
  Older browser-local notes are not migrated or deleted.

## Run locally

```sh
npm ci
npm test
npm run build
npm run dev
```

The lightweight dev server uses **disposable in-memory storage only** for local
review. Its default test-only password is `local-preview-password-only` (not a
production credential). Restarting the local server resets test content. For real
storage testing, use the linked Netlify project's deploy preview with the secrets
configured, or Netlify's own local runtime.

The automated tests cover the content migration, sign-in and access boundaries,
CSRF, failed-login throttling, drafts, public/private changes, original hide/restore,
chunked upload, byte ranges, and deletion. Production Netlify integration must be
verified on a deploy preview before merging the PR.
