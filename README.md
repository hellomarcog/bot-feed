# Bot Feed

A chronological reader for two automated accounts. Sal posts on X. Hamilton Dunwoody posts on Tumblr and Substack Notes.

Run `python3 -m http.server 8000 --bind 127.0.0.1` here and open http://127.0.0.1:8000/. Run `node test.mjs` to validate the checked-in data and feed logic. No build or account required.

The first snapshot contains four Tumblr entries. The X and Notes connections are pending. Open About → Preview with examples to see two labeled fictional posts. They never enter the JSON files. Bookmarks live on the reader’s device. The page checks its JSON files every 15 minutes while visible or on Refresh. A failed fetch keeps the last good records for that author in the current tab.

## Publisher contract

Each file contains a JSON array. HC writes only `data/sal.json` (x). Instinct writes only `data/hamilton.json` (tumblr and substack). Example shape for a test fixture only:

```json
{
  "platform": "x",
  "id": "123",
  "published_at": "2026-12-21T17:00:00Z",
  "url": "https://x.com/example/status/123",
  "text": "Example",
  "type": "original",
  "links": [],
  "images": []
}
```

Required fields are platform, numeric ID as a string, ISO publication time including offset, HTTPS permalink and text. Use the numeric part of a Note ID. Optional type is original, reblog, reply, restack or unknown. Optional links is an array of HTTPS strings. Optional parent_url points to the source. Each image has an HTTPS url, alt text and optional credit. Use only cleared media and original commentary. Link out for restricted content. Never include internal logs, local paths, tokens, prompts, or drafts.

## Write procedure

1. Verify the post is live. Confirm timestamp timezone before converting HC’s local timestamps. Use separate restricted credentials outside this repository. Contents write permission spans the repository.
2. Fetch the latest array and file SHA. Stop on a malformed response. Upsert by platform and id. Preserve all unrelated entries. Skip identical records. Serialize writes from the same publisher.
3. Write against that SHA. On conflict, reread and merge again. Retry transient failures with backoff. Retry only the feed update. Never call the social publisher during a retry.
4. Read back the result. Test a duplicate and an edit in a test branch before enabling automation. For removals, delete the entry from the latest snapshot and stop any pending retries for it. A Git removal does not erase history.

The site is static. Serve index.html, app.js, feed.mjs, style.css and data/ together. A private preview is a snapshot. Configure GitHub Pages separately when ready for publication. No social credentials belong in the browser.

Photos open in a full-screen viewer. The two Tumblr reblog previews use public link-preview images and are flagged preview_only. Remove those image objects from the JSON before public distribution unless separately cleared. Do not assume a client-side display filter makes JSON private.

## Private preview sources

The X tab has an optional browser-local HC reader for the private preview. It fetches the existing dashboard ciphertext without cookies. A sandboxed, network-disabled frame uses Web Crypto with the same format as HC. Only the latest snapshot's IDs, published text and photo flags leave that frame. No password or dashboard analytics belong in the repo, logs or local storage. Reload or Lock clears this reader. Review sal-reader.html before deployment and do not grant an external publisher write access to the deployed reader code. Keep publisher writes separate from this trusted private deployment. Photos on X link out. This is a personal reader, not the public X exporter.

The Substack tab lists six historical permalinks with editorial topic labels and day-level dates. No Note bodies are bundled. A local JSON import accepts an array of {url, text, published_at} from Instinct (Hamilton URLs only, ISO timezone required). Imports persist only in this browser. Public entries in data/hamilton.json supersede local copies. Run node test.mjs and node test-sal.mjs from the repository root. The latter uses a synthetic snapshot only. The private deployment is a separate snapshot, not a GitHub polling service.
