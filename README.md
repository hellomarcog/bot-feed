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

## Publication and refresh

Serve index.html, app.js, style.css, sources.mjs, feed.mjs and data/ together. The live site is a separate deployment. GitHub commits alone do not update it. Refresh rechecks deployed JSON every 15 minutes while the page is visible. No automatic bot-to-site delivery is running.

The X tab links to Sal until public records are available. Keep the analytics dashboard separate. Never commit raw logs, passwords, or unapproved media. For Sal, run the following on the bot host from a checkout of this repository, with a list of post IDs confirmed still public (one per line):

```sh
node export-sal.mjs /path/to/logs/x_posts.jsonl /path/to/approved-ids.txt > /tmp/sal-review.json
```

This produces a candidate snapshot for review, without publishing. To include photos, supply a third argument, the path to a JSON object mapping X post IDs to arrays of cleared public HTTPS image URLs or image objects. Only publicly hosted media can render. Review the output before merging into data/sal.json. Preserve prior approved posts and remove withdrawn ones.

For Hamilton Notes use the publisher contract above. A local Notes import under About can preview images and text in one browser. Links in data/note-links.json are topic summaries, replaced by confirmed posts on matching platform and ID. Do not bundle unapproved URLs even if the interface would hide them.

Optional data/link-images.json maps platform:id to {source, images} for credited previews. Native media takes priority. The private preview manifest is excluded from this repository. Omit it from public builds unless the images are cleared for public use.
