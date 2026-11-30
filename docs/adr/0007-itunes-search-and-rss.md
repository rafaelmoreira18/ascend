# 7. iTunes Search and RSS for podcasts

Status: accepted

## Context

The Learn tab lets a user search podcasts by topic, follow shows, queue episodes and resume where they
stopped. The app this product grew out of scraped YouTube for the same purpose, which breaks whenever
the page changes and sits badly with the site's terms. We need a catalog that is public, stable, free
and needs no account, so that anyone can run the project from a clone.

## Decision

Shows come from the iTunes Search API (search by term and by genre), which needs no key. Episodes come
from each show's own RSS feed, fetched and parsed by the API and cached in `podcast_shows` and
`podcast_episodes`, shared tables refreshed on a schedule for followed shows. The browser plays audio
straight from the publisher's enclosure URL; the API never downloads, stores or proxies audio. Only
playback progress and seconds listened per day are stored per user.

## Consequences

- No credentials, no quota to pay for, nothing to configure in a fresh environment.
- Publishers keep their download statistics and we carry no audio bandwidth or copyright exposure.
- The API needs outbound internet, which is why the Fargate task has a public address.
- Feeds are untrusted input: fetches need a timeout and a size cap, and parsed fields are treated as
  text. Artwork and audio come from arbitrary hosts, so the content security policy allows `https:` for
  images and media while keeping scripts and connections on our own origin.
- The Search API is rate limited per address and offers no guarantee; results are cached, and search
  degrades to "try again" without affecting the rest of the app.

## Alternatives considered

- **Scraping a video or podcast site.** Fragile and against the terms; the thing we are leaving behind.
- **Podcast Index.** Open and richer, but needs an API key and secret per deployment.
- **Spotify or YouTube APIs.** OAuth, quotas, and playback only through their own players.
- **Proxying audio through our API.** Would allow offline listening; costs bandwidth and takes on a
  responsibility for content that we do not want.
