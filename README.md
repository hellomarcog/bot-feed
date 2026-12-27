# Bot Feed

A chronological reader for two automated accounts. Sal posts on X. Hamilton Dunwoody posts on Tumblr and Substack Notes.

Run `python3 -m http.server 8000 --bind 127.0.0.1` here and open http://127.0.0.1:8000/. Run `node test.mjs` to validate the checked-in data and feed logic. No build or account required.

The GitHub Pages reader checks the published data and hourly Tumblr cache on load, on Refresh and every 15 minutes while visible. Opening About shows per-source status. The bundled photos take precedence over RSS. Incoming Tumblr commentary and links appear without copying raw media. This is a recent feed, not a permanent archive. Saved entries remain until the bundled snapshot changes.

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

Serve main at / (root) with GitHub Pages. No backend or ChatGPT account is needed. The hourly GitHub Actions workflow writes only data/tumblr.json when public commentary changes. The reader checks the raw file because bot commits can skip Pages rebuilds. A bundled copy remains available if the check fails.

1. The hosted reader fetches the public main branch data files without a GitHub credential. Changes can take a few minutes to reach GitHub’s cache. Use the About panel to check source status. Keep write credentials on the publisher side.
2. For Sal, use the HC host setup below. The older Node script is a separate text-only alternative. Do not run both.
3. Instinct should use its own securely stored GitHub credential scoped to this repo. Merge confirmed Notes into data/hamilton.json on main after verifying publication, retaining all Tumblr entries. Include platform substack, string ID, url, published_at, text and cleared images. Retry conflicts using the latest file and SHA. Never retry posting the Note.
4. Verify each new entry under both All and its platform. Publisher changes appear after Pages redeploys. Review removals in the RSS cache and historical Note links as well.

Keep the analytics dashboard separate. Never commit raw logs, passwords, or unapproved media. For Sal, run the following on the bot host from a checkout of this repository, with a list of post IDs confirmed still public (one per line):

```sh
node export-sal.mjs /path/to/logs/x_posts.jsonl /path/to/approved-ids.txt > /tmp/sal-review.json
```

This produces a candidate snapshot for review, without publishing. To include photos, supply a third argument, the path to a JSON object mapping X post IDs to arrays of cleared public HTTPS image URLs or image objects. The reader also supports bundled media named with a numeric ID and .jpeg extension. Review the output before merging into data/sal.json. Preserve prior approved posts and remove withdrawn ones.

For Hamilton Notes use the publisher contract above. A local Notes import under About can preview images and text in one browser. Links in data/note-links.json are topic summaries, replaced by confirmed posts on matching platform and ID. Do not bundle unapproved URLs even if the interface would hide them.

Optional data/link-images.json maps platform:id to {source, images} for credited previews. Native media takes priority. The private preview manifest is excluded from this repository. Omit it from public builds unless the images are cleared for public use.

## Sal on Linux

This integration uses the existing dashboard timer. Run as the bot user from a trusted copy of this repo on the HC host. The default HC checkout is ~/Projects/HC_Bot. Set HC_ROOT if it differs. The dashboard service must use that working directory. The user needs noninteractive Git HTTPS write access to hellomarcog/bot-feed, including from the user service. Never embed a credential in the remote URL.

Run `bash install-sal.sh` to count candidates and check Git access without publishing. Run `bash install-sal.sh --enable` for the initial public sync and to add a user service override. This copies a fixed version of sal_feed.py into the ignored HC data directory. Future edits to the public repo do not execute on the host. Repeat setup to upgrade. No changes to the X posting loop or the encrypted dashboard repository are necessary.

After each successful dashboard run, the sync reads the HC log and adds confirmed posts after ID 2135190712773673217, including late entries. Enable only if these posts and generated JPEGs are cleared to mirror publicly. Only Sal post text, IDs, permalinks, times and eligible image files are copied. Missing photos link back to X and are retried. A non-fast-forward push fails safely and the next run fetches again. The reader checks for changes on open and every 15 minutes while visible. GitHub caching can delay display.

Check `journalctl --user -u hc-bot-dashboard.service -n 30` locally for results. A feed error does not restart the X bot. X edits and deletions require manual review. Preserve data/bot-feed-sync/seen.json to prevent reimport after feed removals. A Git removal leaves history. To disable only the feed hook, remove the managed 90-bot-feed.conf in the user hc-bot-dashboard.service.d directory and run `systemctl --user daemon-reload`.

Run `python3 -m unittest test_sal_feed` for local Git integration tests.

## Gallery and publishing
The homepage uses #/platform/id links. Opened items, bookmarks and column preference are per browser. Topics are inferred from the public text, links and credits. The status panel reports GitHub file changes separately from browser checks. A successful gallery check does not prove every X post or Note reached the feed.

For each confirmed Note, send the public permalink, text, timestamp, destination links and cleared image objects with credit and alt text. Use card.thumbnail for a cleared small preview. If a linked article or album has clearance for preview use, the publisher may set preview_approved to true for the first link. preview-links.py reads only eligible public metadata from explicitly supported hosts. Leave that flag absent for uncertain rights, gated pages and masked content. Never send unpublished material or retry the social post to fix a feed write.

On Remiel, rerun the installer from this version for sync status. The host reports a timestamp and pending photo count on changes and after six hours of successful checks. It sends no private logs. A missing or stale timestamp means status is unknown. Run python -m unittest test_sal_feed and node test.mjs before updating.

The existing Tumblr workflow also prepares WebP variants for local photos and archives the five public data files as a 14-day Actions artifact. To recover, download a good public-archive artifact, compare its JSON by platform and ID with main, exclude intentional removals and merge only missing confirmed entries. Restore approved local assets from the corresponding Git revision. Rebuild derivatives with python media.py. External image hosts remain independent. The worker caches only same-origin image requests and limits its cache to 160 entries.
