# learn

Podcasts. Owns the shared catalog (`podcast_shows`, `podcast_episodes`) and what each user does with it
(`podcast_follows`, `queue_items`, `listening_progress`, `listening_days`). Shows come from the Apple
Podcasts directory, episodes from each show's RSS feed. Audio is never proxied or stored: the client
plays the publisher's URL.

```
podcasts.controller
 ├─ catalog/catalog.service ── itunes.directory ─┐
 │                          └─ feed-reader ──────┼─ outbound/OutboundHttp (port)
 │   catalog/feed-refresh.job (cron) ────────────┘     └─ NodeOutboundHttp + address-guard
 ├─ library.service   (follows, queue, continue)
 └─ progress.service ── learn-habit.feeder ── habits module (HabitLogsService) ── xp module
```

## Routes

| Route                                  | Notes                                                                                                     |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `GET /podcasts/genres`                 | `PodcastTopic[]`: the 12 curated topics (`topics.ts`), each mapped to directory genres                    |
| `GET /podcasts/search?q=&genre=`       | `PodcastShow[]`. `q` searches; `genre` alone lists the topic's chart; both search and filter by the topic |
| `GET /podcasts/shows/{id}?cursor=`     | `PodcastShowPage`: the show and 20 episodes, newest first, `nextCursor`, `stale`                          |
| `GET /podcasts/follows`                | `PodcastShow[]`, latest follow first                                                                      |
| `PUT /podcasts/follows/{showId}`       | `PodcastShow`. Idempotent                                                                                 |
| `DELETE /podcasts/follows/{showId}`    | `204`, also when it was not followed                                                                      |
| `GET /podcasts/queue`                  | `PodcastEpisode[]` in playing order                                                                       |
| `PUT /podcasts/queue`                  | `{ episodeIds }` (max 100, unique, existing) replaces the queue; answers the new queue                    |
| `PUT /podcasts/progress/{episodeId}`   | `{ positionSeconds, durationSeconds, listenedSeconds, day }` -> `ListeningProgress`                       |
| `GET /podcasts/continue`               | `PodcastEpisode[]`: started, not finished, last played first (max 10)                                     |

Every episode carries the user's `progress` (or `null`) and `queued`; every show carries `followed`.

Error codes: `catalog_unavailable` (503, the directory did not answer), `feed_unavailable` (502, the feed
cannot be read and nothing was ever stored for the show), `day_out_of_range` (422), `validation_failed`
with `fields` (`q: ['required' | 'minLength']`, `genre: ['isIn']`, `cursor: ['invalid']`,
`episodeIds: ['notFound' | 'arrayUnique' | 'isUuid' | 'arrayMaxSize']`, `listenedSeconds: ['max']`...).

## Catalog

- **Directory** (`catalog/itunes.directory.ts`): `search` by words; for a topic, the top-podcasts chart
  of its genre followed by `lookup` (the chart has no feed URLs). The storefront follows the user's
  language (`us`, `br`). Answers are kept in memory (1 h for a search, 6 h for a chart): the directory
  allows about 20 requests a minute per IP, and it is the same answer for everyone.
- **Shows** found are upserted by `itunes_id`, so each has an id of ours. `genres` stores our topic
  keys, not Apple's localised names.
- **Episodes** are read from the feed when the first page of a show is opened and what is stored is
  older than 3 hours. Only the newest 150 are kept: the download stops once that many `</item>` went
  by (a popular feed is 20 MB and 3000 episodes). If the feed fails, the stored episodes are served with
  `stale: true`. Episodes that left the feed are kept, because people have progress on them.
- **Scheduled refresh** (`feed-refresh.job.ts`, every 30 minutes, 20 feeds a run): followed shows whose
  feed is stale, oldest first. A dead feed is stamped too, so it waits for the next window.
- **Pagination** is keyset: the cursor is the sort key of the last row (`published_at`, `id`), base64url.

## Fetching URLs that somebody else chose (`outbound/`)

Feed URLs come from the directory and, through it, from whoever publishes a feed. `NodeOutboundHttp`:

- http and https only, no credentials in the URL;
- **public addresses only**: loopback, private, link-local (cloud metadata), CGNAT, multicast, reserved,
  IPv6 unique-local and link-local, IPv4-mapped and NAT64 forms of all of them are refused. Literal
  addresses are checked before connecting; names are checked inside the DNS lookup the socket uses, so
  the address that was judged is the one that is connected to (no DNS rebinding), and a name is refused
  if any of its addresses is not public;
- at most 4 redirects, each one checked the same way;
- one deadline for the whole exchange (10 s for a feed, 8 s for the directory) and a cap on the decoded
  body (6 MB for a feed); gzip, deflate and brotli are inflated under the same cap.

`OutboundHttp` is an abstract class used as the injection token. The e2e suite binds `FixtureHttp`
(`test/support/learn.ts`): one real search answer, one real chart with its lookup and two real feeds,
recorded under `test/fixtures/podcasts`. No test opens a socket to the internet.

The parser (`catalog/rss.ts`, `fast-xml-parser`) drops any DOCTYPE, keeps values as text, strips HTML
from descriptions (`text.ts`), reads durations in every format feeds use (`duration.ts`), and lets only
absolute http(s) URLs through for audio and artwork.

## Listening

`PUT /podcasts/progress/{episodeId}` carries two different things:

- **position** is a state: the last report wins. Inside the last 30 seconds or 3% the episode is
  finished (`isEpisodeFinished` in `@ascend/domain`): it leaves "continue" and the queue. Going back
  into a finished episode makes it unfinished again.
- **listenedSeconds** is an increment, measured by the client's wall clock while audio was actually
  playing (never from the playhead, so seeking adds nothing). At most 600 per report. It is added to
  `listening_days` in one atomic statement. The client sends an `Idempotency-Key` with every report, so
  a retry is answered from the stored response and is not counted twice.

When the day's total crosses into a new whole minute, `LearnHabitFeeder` states those minutes on the
`learn` system habit through `HabitLogsService.put`, the same path as a manual log: the habit is done at
its own target (15 minutes on a new account, `LEARN_GOAL_MINUTES`), its XP is awarded once per day by
the ledger's unique key, and the perfect-day bonus and streak follow. The answer carries `learnHabit`
(with `justCompleted`) when that happened, and always the account's `progress`.

## Demo

`demo/learn.demo-step.ts` (order 500): four real shows of different topics followed (Huberman Lab,
Hidden Brain, The Daily Stoic, HBR IdeaCast) with five episodes each from `demo-shows.seed.ts`, one
episode at 46%, one barely started, two finished, three in the queue, and `listening_days` for every
day the habits step logged the `learn` habit. Catalog rows are inserted with `ON CONFLICT DO NOTHING`:
they are shared, and a live refresh knows better than the seed. No network is involved.

## Decisions

- **`follower_count` on `podcast_shows`** (migration 0011, maintained by a trigger on
  `podcast_follows`). The refresh job has no user, so row level security hides every follow from it.
  A counter on the unscoped catalog row answers "is this show followed by anyone" without a policy
  that would let a userless connection read user rows.
- **The feed is read inside the request** when a show is opened and its episodes are stale. It holds
  one pooled connection for at most the 10 s deadline; the background job makes this rare for followed
  shows. A feed is downloaded and parsed before anything is written, so a failure leaves the
  transaction usable and the stored episodes can still be served.
- **The habit only goes up.** Minutes logged by hand (a book, a class) are not lowered by a shorter
  listening total. An archived `learn` habit is left alone; the time still counts in `listening_days`.
- **Wall-clock seconds, not content seconds.** At 2x speed, 15 minutes of listening are 15 minutes of
  the day, whatever length of audio went by.
- **RSS 2.0 only.** Podcast feeds are RSS; an Atom document answers `feed_unavailable`.
- The habit lookup loads the user's habits and logs (`HabitReader.load`), at most once a minute per
  listener. If it ever shows in a profile, look the habit up by `system_key` instead.
