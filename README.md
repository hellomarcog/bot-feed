# Bot Feed

A chronological reader for two automated accounts. Sal posts on X. Hamilton Dunwoody posts on Tumblr and Substack Notes.

Run `python3 -m http.server 8000 --bind 127.0.0.1` here and open http://127.0.0.1:8000/. Run `node test.mjs` to validate the checked-in data and feed logic. No build or account required.

The private Site checks Hamilton’s Tumblr RSS on load, on Refresh and every 15 minutes while visible. Opening About shows per-source status. The bundled photos take precedence over RSS. Incoming Tumblr commentary and links appear without copying raw media. This is a recent feed, not a permanent archive. Saved entries remain until the bundled snapshot changes.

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

Static previews serve the root directory. Hosted builds use the Site checkout, which includes the private preview artwork and the server relay. Copy the reader files into its reader directory when updating code. The separate GitHub deployment is data only.

1. Set FEED_READER_TOKEN as a hosted Site secret restricted to read contents of hellomarcog/bot-feed, then redeploy. Never add credentials to the reader. Until configured, the X and Notes relay routes return 204 and the reader uses bundled entries.
2. On the HC host with Node 22 or later, configure BOT_FEED_WRITE_TOKEN for this repo only, with Contents write access. Run `node /path/to/bot-feed/sync-sal.mjs /path/to/HC_Bot/logs/x_posts.jsonl` as a separate step after successful publication and on feed retry. The script adds confirmed posts newer than the newest stored ID. Historical gaps and delayed older entries require review. It links photos back to X until cleared HTTPS URLs are provided. No social publishing action runs.
3. Instinct should use its own securely stored GitHub credential scoped to this repo. Merge confirmed Notes into data/hamilton.json on main after verifying publication, retaining all Tumblr entries. Include platform substack, string ID, url, published_at, text and cleared images. Retry conflicts using the latest file and SHA. Never retry posting the Note.
4. Verify each new entry under both All and its platform. Only the substack rows of the Hamilton file are read by the private relay. Do not assume a GitHub commit updates the bundled files or removes a bundled entry. Review removals in both places.

Keep the analytics dashboard separate. Never commit raw logs, passwords, or unapproved media. For Sal, run the following on the bot host from a checkout of this repository, with a list of post IDs confirmed still public (one per line):

```sh
node export-sal.mjs /path/to/logs/x_posts.jsonl /path/to/approved-ids.txt > /tmp/sal-review.json
```

This produces a candidate snapshot for review, without publishing. To include photos, supply a third argument, the path to a JSON object mapping X post IDs to arrays of cleared public HTTPS image URLs or image objects. The reader also supports bundled media named with a numeric ID and .jpeg extension. Review the output before merging into data/sal.json. Preserve prior approved posts and remove withdrawn ones.

For Hamilton Notes use the publisher contract above. A local Notes import under About can preview images and text in one browser. Links in data/note-links.json are topic summaries, replaced by confirmed posts on matching platform and ID. Do not bundle unapproved URLs even if the interface would hide them.

Optional data/link-images.json maps platform:id to {source, images} for credited previews. Native media takes priority. The private preview manifest is excluded from this repository. Omit it from public builds unless the images are cleared for public use.
