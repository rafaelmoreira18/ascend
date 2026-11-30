/**
 * The shows a demo account follows, with their newest episodes as the feeds listed them when this file
 * was written. Real catalog data, recorded once: creating a demo never waits for the network. Opening
 * one of these shows in the app refreshes its episodes from the live feed like any other show.
 */
export interface DemoEpisode {
  guid: string;
  title: string;
  description: string;
  publishedAt: string | null;
  durationSeconds: number | null;
  audioUrl: string;
  artworkUrl: string | null;
}

export interface DemoShow {
  itunesId: number;
  title: string;
  author: string;
  feedUrl: string;
  artworkUrl: string | null;
  topics: string[];
  description: string;
  episodes: DemoEpisode[];
}

export const DEMO_SHOWS: readonly DemoShow[] = [
  {
    itunesId: 1545953110,
    title: 'Huberman Lab',
    author: 'Scicomm Media',
    feedUrl: 'https://feeds.megaphone.fm/hubermanlab',
    artworkUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/9a/d3/19/9ad31912-0b5a-a16e-2d7c-9fd074698b9c/mza_8994222203629500925.jpg/600x600bb.jpg',
    topics: ['health-fitness', 'science'],
    description:
      'The Huberman Lab podcast is hosted by Andrew Huberman, Ph.D., a neuroscientist and tenured professor in the department of neurobiology, and by courtesy, psychiatry and behavioral sciences at Stanford School of Medicine. The podcast discusses neuroscience and science-based tools, including how our brain and its connections with the organs of our body control our perceptions, our behaviors, and our health, as well as…',
    episodes: [
      {
        guid: 'a02bcadc-ec20-11f1-b8b2-cb26526008ef',
        title: 'Male and Female Differences in Memory | Dr. Larry Cahill',
        description:
          'Dr. Larry Cahill, PhD, is a Professor of Neurobiology and Behavior at the University of California, Irvine, and an expert on male versus female differences in memory formation and recall and on the roles that stress and hormones play in those differences. We discuss how men and women remember the same events…',
        publishedAt: '2026-11-30T09:00:00.000Z',
        durationSeconds: 7629,
        audioUrl: 'https://traffic.megaphone.fm/SCIM9138229130.mp3',
        artworkUrl: null,
      },
      {
        guid: 'd95b9eae-e94b-11f1-9c10-33daee1a3457',
        title: 'Essentials: How to Learn Better & Create Your Best Future | Tim Ferriss',
        description:
          'In this episode of Huberman Lab Essentials, my guest is Tim Ferriss, a bestselling author, technology investor, and host of The Tim Ferriss Show podcast. We discuss Tim’s approach to exploration, self-experimentation, and mastery, as well as his own experiences with depression, suicidal thoughts, and childhood…',
        publishedAt: '2026-11-26T09:00:00.000Z',
        durationSeconds: 2207,
        audioUrl: 'https://traffic.megaphone.fm/SCIM6636160771.mp3',
        artworkUrl:
          'https://megaphone-images.spotifycdn.com/podcasts/d95b9eae-e94b-11f1-9c10-33daee1a3457/image/c939ff80ce31857dd7c3855498b342f4.jpg?ixlib=rails-4.3.1&max-w=3000&max-h=3000&fit=crop&auto=format,compress',
      },
      {
        guid: 'b2267bc6-e6f6-11f1-8b7b-5398ec89120f',
        title: 'Access the Power of Now to Experience Life More Fully | Eckhart Tolle',
        description:
          'Eckhart Tolle is a world-revered spiritual teacher and author known for sharing practical tools that allow people to experience life more richly. We discuss, and Eckhart demonstrates, how you can access greater inner peace, authenticity, creativity, and connection in your everyday life. Eckhart also shares tools for…',
        publishedAt: '2026-11-23T09:00:00.000Z',
        durationSeconds: 7587,
        audioUrl: 'https://traffic.megaphone.fm/SCIM2906825276.mp3',
        artworkUrl: null,
      },
      {
        guid: 'd3d737d6-e3c9-11f1-bc08-bf160cd81745',
        title: "Essentials: Nicotine's Effects on the Brain & Body & How to Quit Smoking or Vaping",
        description:
          'In this Huberman Lab Essentials episode, I explain how nicotine affects the brain and body, including how it increases dopamine, acetylcholine and norepinephrine to boost motivation, focus and alertness, suppresses appetite and raises heart rate and blood pressure. I distinguish nicotine itself from its delivery…',
        publishedAt: '2026-11-19T09:00:00.000Z',
        durationSeconds: 2161,
        audioUrl: 'https://traffic.megaphone.fm/SCIM1478506107.mp3',
        artworkUrl:
          'https://megaphone-images.spotifycdn.com/podcasts/d3d737d6-e3c9-11f1-bc08-bf160cd81745/image/c939ff80ce31857dd7c3855498b342f4.jpg?ixlib=rails-4.3.1&max-w=3000&max-h=3000&fit=crop&auto=format,compress',
      },
      {
        guid: 'e8eac1ce-e171-11f1-af95-9b5bcbec7ee5',
        title: 'Mushrooms for the Mind & Immune System | Paul Stamets',
        description:
          'Paul Stamets is widely regarded as the father of modern applied mycology for his work on fungi and their applications in human health. We discuss how mushrooms and other fungi affect, and can improve, our immune system; how certain non-psychedelic mushrooms can enhance cognition and brain plasticity; and the use of…',
        publishedAt: '2026-11-16T09:00:00.000Z',
        durationSeconds: 8935,
        audioUrl: 'https://traffic.megaphone.fm/SCIM1074623919.mp3',
        artworkUrl: null,
      },
    ],
  },
  {
    itunesId: 1028908750,
    title: 'Hidden Brain',
    author: 'Hidden Brain, Shankar Vedantam',
    feedUrl: 'https://feeds.simplecast.com/kwWc0lhf',
    artworkUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/e2/18/b8/e218b838-b790-3a33-441f-c3772d9abbbf/mza_6896085647855199484.jpg/600x600bb.jpg',
    topics: ['science'],
    description:
      "Why do I feel stuck? How can I become more creative? What can I do to improve my relationships? If you’ve ever asked yourself these questions, you’re not alone. On Hidden Brain, we help you understand your own mind — and the minds of the people around you. (We're routinely rated the #1 science podcast in the United States.) Hosted by veteran science journalist Shankar Vedantam.",
    episodes: [
      {
        guid: 'f3b10201-39da-414e-9b18-276afcdf5d40',
        title: 'Music and Your Mind',
        description:
          "Music has a remarkable ability to transport us to another time and place. A familiar song can bring back vivid memories or stir emotions we haven't felt in years. This week, music psychologist Elizabeth Margulis explores how our brains transform sounds into deeply personal experiences, and why the meaning of music…",
        publishedAt: '2026-11-23T15:00:00.000Z',
        durationSeconds: 5586,
        audioUrl:
          'https://mgln.ai/e/2/dts.podtrac.com/redirect.mp3/stitcher.simplecastaudio.com/df179a36-a022-41e3-bf7c-b7a4efc6f51e/episodes/6ea5177f-15f6-4533-97c4-0ad4388c15bf/audio/128/default.mp3?aid=rss_feed&awCollectionId=df179a36-a022-41e3-bf7c-b7a4efc6f51e&awEpisodeId=6ea5177f-15f6-4533-97c4-0ad4388c15bf&feed=kwWc0lhf',
        artworkUrl: null,
      },
      {
        guid: 'bc3b8732-f7ff-4a0d-b3dc-b96c93fb27d3',
        title: 'Just Watch Me!',
        description:
          'When someone doubts our abilities, it can shake our confidence and make us question ourselves. But sometimes, being underestimated can motivate us to work harder and accomplish things others thought were impossible. Organizational scientist Samir Nurmohamed studies what he calls the "underdog effect." He explains why…',
        publishedAt: '2026-11-16T15:00:00.000Z',
        durationSeconds: 5344,
        audioUrl:
          'https://mgln.ai/e/2/dts.podtrac.com/redirect.mp3/stitcher.simplecastaudio.com/df179a36-a022-41e3-bf7c-b7a4efc6f51e/episodes/c7469146-919a-4466-bf78-04a0b5c1a371/audio/128/default.mp3?aid=rss_feed&awCollectionId=df179a36-a022-41e3-bf7c-b7a4efc6f51e&awEpisodeId=c7469146-919a-4466-bf78-04a0b5c1a371&feed=kwWc0lhf',
        artworkUrl: null,
      },
      {
        guid: '71e560a4-8dd4-44a6-9dce-4dab1372a9f8',
        title: 'Dropping the Mask',
        description:
          'Have you ever downplayed some aspect of your identity? Maybe you don’t hide it, but you don’t bring it up with certain people, either. It turns out that these subtle disguises can have powerful effects on how we view ourselves. This week, we bring you a favorite conversation with legal scholar Kenji Yoshino. He…',
        publishedAt: '2026-11-09T15:00:00.000Z',
        durationSeconds: 6186,
        audioUrl:
          'https://mgln.ai/e/2/dts.podtrac.com/redirect.mp3/stitcher.simplecastaudio.com/df179a36-a022-41e3-bf7c-b7a4efc6f51e/episodes/a8a45ef2-e782-4c6b-9018-9d99b0f2865f/audio/128/default.mp3?aid=rss_feed&awCollectionId=df179a36-a022-41e3-bf7c-b7a4efc6f51e&awEpisodeId=a8a45ef2-e782-4c6b-9018-9d99b0f2865f&feed=kwWc0lhf',
        artworkUrl: null,
      },
      {
        guid: '41bb5919-9678-4d19-a5e3-e0f54843519d',
        title: 'How Love Really Works',
        description:
          "Most of us have ideas about what we’re looking for in a romantic partner. But psychologist Paul Eastwick says these preferences are surprisingly poor guides for finding love. He explains why attraction is so difficult to predict, and what the research suggests is the best way to meet someone with whom you'll connect.…",
        publishedAt: '2026-11-02T15:00:00.000Z',
        durationSeconds: 5434,
        audioUrl:
          'https://mgln.ai/e/2/dts.podtrac.com/redirect.mp3/stitcher.simplecastaudio.com/df179a36-a022-41e3-bf7c-b7a4efc6f51e/episodes/fa6090e5-2f93-4e8c-b4a0-7b7882277150/audio/128/default.mp3?aid=rss_feed&awCollectionId=df179a36-a022-41e3-bf7c-b7a4efc6f51e&awEpisodeId=fa6090e5-2f93-4e8c-b4a0-7b7882277150&feed=kwWc0lhf',
        artworkUrl: null,
      },
      {
        guid: '794b679d-fa66-497c-b728-c0796fb03bed',
        title: 'The Story of Stories',
        description:
          'Why is my friend late? How does nuclear fission work? What can I do to help my baby sleep through the night? We all feel the need to understand why certain things happen. Some researchers think the drive to explain the world is a basic human impulse, similar to thirst or hunger. This week on Hidden Brain,…',
        publishedAt: '2026-10-26T14:00:00.000Z',
        durationSeconds: 5449,
        audioUrl:
          'https://mgln.ai/e/2/dts.podtrac.com/redirect.mp3/stitcher.simplecastaudio.com/df179a36-a022-41e3-bf7c-b7a4efc6f51e/episodes/e77a4d6c-1d6b-4fe7-839d-2c85a7ee5484/audio/128/default.mp3?aid=rss_feed&awCollectionId=df179a36-a022-41e3-bf7c-b7a4efc6f51e&awEpisodeId=e77a4d6c-1d6b-4fe7-839d-2c85a7ee5484&feed=kwWc0lhf',
        artworkUrl: null,
      },
    ],
  },
  {
    itunesId: 1430315931,
    title: 'The Daily Stoic',
    author: 'Daily Stoic | Backyard Ventures',
    feedUrl: 'https://feeds.acast.com/public/shows/6abacdd76ffb28f8d6775e00',
    artworkUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/00/4b/cd/004bcd1b-3036-86ae-2394-e3ac6798cace/mza_2488584016134530967.jpeg/600x600bb.jpg',
    topics: ['business', 'education'],
    description:
      'For centuries, all sorts of people—generals and politicians, athletes and coaches, writers and leaders—have looked to the teachings of Stoicism to help guide their lives. Each day, author and speaker Ryan Holiday brings you a new lesson about life, inspired by the thoughts and writings of great Stoic thinkers like Marcus Aurelius and Seneca the Younger. Daily Stoic Podcast also features Q+As with listeners and…',
    episodes: [
      {
        guid: '6b05f0d3270a6e4342b3519e',
        title: 'If You’ve Been Blessed, Be A Blessing | Pretend Today Is The End',
        description:
          'How quickly we traded presence for presents, traded being with family for fighting with strangers to get a better spot in line for more stuff we don’t need…\n\nFor the last seven years, we’ve teamed up with Feeding America to provide over 15 million meals for hungry families all over the country. How amazing is that?…',
        publishedAt: '2026-11-30T08:00:00.000Z',
        durationSeconds: 492,
        audioUrl:
          'https://sphinx.acast.com/p/open/s/6abacdd76ffb28f8d6775e00/e/6b05f0d3270a6e4342b3519e/media.mp3',
        artworkUrl: 'https://assets.pippa.io/shows/6abacdd76ffb28f8d6775e00/show-cover.jpeg',
      },
      {
        guid: '6b09a377266c423e7acd6a2e',
        title: 'How To Build The Courage To Do Anything',
        description:
          'Seneca lived through the reign of Nero, Marcus Aurelius endured plagues, famines, floods, and wars, and Cato faced down Julius Caesar. So how did the Stoics do it? How were they so brave under fire, both literally and figuratively?\n\nFor the last seven years, we’ve teamed up with Feeding America to provide over 15…',
        publishedAt: '2026-11-29T08:00:00.000Z',
        durationSeconds: 1793,
        audioUrl:
          'https://sphinx.acast.com/p/open/s/6abacdd76ffb28f8d6775e00/e/6b09a377266c423e7acd6a2e/media.mp3',
        artworkUrl: 'https://assets.pippa.io/shows/6abacdd76ffb28f8d6775e00/show-cover.jpeg',
      },
      {
        guid: '6b09a636266c423e7acd6a2f',
        title: 'How Do You Rebuild a Life You Burned Down? | A.J. Daulerio',
        description:
          'In 2012, while serving as editor-in-chief of Gawker, A.J. Daulerio published an excerpt of a secretly recorded sex tape of Hulk Hogan without his consent. The decision led to a lawsuit secretly funded by billionaire Peter Thiel, resulting in a $140 million verdict in 2016 that ultimately drove Gawker Media into…',
        publishedAt: '2026-11-28T08:00:00.000Z',
        durationSeconds: 3712,
        audioUrl:
          'https://sphinx.acast.com/p/open/s/6abacdd76ffb28f8d6775e00/e/6b09a636266c423e7acd6a2f/media.mp3',
        artworkUrl:
          'https://assets.pippa.io/shows/6abacdd76ffb28f8d6775e00/1795794527970-78f4ee7d-e73b-45d3-bc28-9b1c580c98fa.jpeg',
      },
      {
        guid: '6b049d1b30abd04beddcc1e8',
        title: 'Let’s Be Good Stoics Today | Funny How That Works Out',
        description:
          'That nice, warm feeling you’re carrying over from Thanksgiving? That fullness after your big family get-together? From the meal, from the company, from all of it?\nIt’s important that you realize not everyone is feeling that right now.\n\nFor the last seven years, we’ve teamed up with Feeding America to provide over 15…',
        publishedAt: '2026-11-27T08:00:00.000Z',
        durationSeconds: 520,
        audioUrl:
          'https://sphinx.acast.com/p/open/s/6abacdd76ffb28f8d6775e00/e/6b049d1b30abd04beddcc1e8/media.mp3',
        artworkUrl: 'https://assets.pippa.io/shows/6abacdd76ffb28f8d6775e00/show-cover.jpeg',
      },
      {
        guid: '6b048e2330abd04beddcc1e6',
        title: 'Can You Be Grateful For The Hard Stuff? | A Stoic Reminder for Thanksgiving',
        description:
          'We all have much to be thankful for. That’s what Thanksgiving (which the US is celebrating today) is all about. But the Stoics urge us to take this practice even further. Can you work to be grateful for the less obvious things?\n\nFor the last seven years, we’ve teamed up with Feeding America to provide over 15 million…',
        publishedAt: '2026-11-26T08:00:00.000Z',
        durationSeconds: 852,
        audioUrl:
          'https://sphinx.acast.com/p/open/s/6abacdd76ffb28f8d6775e00/e/6b048e2330abd04beddcc1e6/media.mp3',
        artworkUrl: 'https://assets.pippa.io/shows/6abacdd76ffb28f8d6775e00/show-cover.jpeg',
      },
    ],
  },
  {
    itunesId: 152022135,
    title: 'HBR IdeaCast',
    author: 'Harvard Business Review',
    feedUrl: 'http://feeds.harvardbusiness.org/harvardbusiness/ideacast',
    artworkUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/28/4b/4e/284b4e44-9a28-dabf-e853-e60c43e380ad/mza_6581779795008535928.jpg/600x600bb.jpg',
    topics: ['business', 'entrepreneurship'],
    description: 'A weekly podcast featuring the leading thinkers in business and management.',
    episodes: [
      {
        guid: 'tag:audio.hbr.org,2006-05-08:ideacast.1106b',
        title:
          'Innovation Summit 2026: FedEx’s Raj Subramaniam on Innovating at the Speed of Global Commerce',
        description:
          'In this special bonus episode, recorded live at HBR’s Innovation Summit, Raj Subramaniam, CEO of FedEx, talks with Adi Ignatius about how FedEx uses AI at scale, stays customer focused during rapid shifts in global supply chains, and continues to innovate while sticking to the company’s founding principals and…',
        publishedAt: '2026-11-25T11:06:22.000Z',
        durationSeconds: 1774,
        audioUrl:
          'https://audio.hbr.org/ideacast/20261120131324_193061-InnovationSummit2026_FedEx_sRajSubramaniamonInnovatingattheSpeedofGlobalCommerce.mp3',
        artworkUrl: null,
      },
      {
        guid: 'tag:audio.hbr.org,2006-05-08:ideacast.1106',
        title: 'The Subtle Marketing Tactics That Shape What We Buy',
        description:
          '‘Tis the season of shopping. But when customers fill their carts, are they making rational decisions about what to purchase? Or have brands been tugging the strings, deploying sophisticated psychological tactics to influence customers to spend more money?\nAarron Atkinson-Toal, assistant professor of marketing at…',
        publishedAt: '2026-11-24T11:04:11.000Z',
        durationSeconds: 1558,
        audioUrl:
          'https://audio.hbr.org/ideacast/20261120124023_745115-TheSubtleMarketingTacticsThatShapeWhatWeBuy.mp3',
        artworkUrl: null,
      },
      {
        guid: 'tag:audio.hbr.org,2006-05-08:ideacast.1105b',
        title: 'Innovation Summit 2026: Block’s Jack Dorsey on Building a Company Around Intelligence',
        description:
          "The biggest obstacle to getting more value from AI may not be the technology, but the way your company is organized. Block Head, Chairman and Cofounder Jack Dorsey sat down with Executive Editor Alison Beard at HBR’s recent Innovation Summit event to explain how he's rethinking traditional hierarchies, redefining the…",
        publishedAt: '2026-11-19T11:09:30.000Z',
        durationSeconds: 2185,
        audioUrl:
          'https://audio.hbr.org/ideacast/20261118072624_894716-InnovationSummit2026_Block_sJackDorseyonBuildingaCompanyAroundIntelligence.mp3',
        artworkUrl: null,
      },
      {
        guid: 'tag:audio.hbr.org,2006-05-08:ideacast.1105',
        title: 'Who Will Make a Great Leader? There’s a Test for That.',
        description:
          'Whether businesses are promoting from within or bringing in somebody from the outside, leaders must make a bet: Is this person going to innovate? Are they going to get the best out of people? Will they be collaborative? Have vision?\nOur guest today is David Deming, a professor of economics at Harvard University and…',
        publishedAt: '2026-11-17T11:04:51.000Z',
        durationSeconds: 1719,
        audioUrl:
          'https://audio.hbr.org/ideacast/20261112081333_714194-WhoWillMakeaGreatLeader_There_saTestforThat.mp3',
        artworkUrl: null,
      },
      {
        guid: 'tag:audio.hbr.org,2006-05-08:ideacast.1104',
        title: 'What Customers Really Value—and Why Leaders Keep Getting It Wrong',
        description:
          'Good leaders believe they understand customer priorities. They invest heavily in data, direct conversations, and really knowing their industry. But according to Vikas Mittal, a professor of marketing at the Jones Graduate School of Business at Rice University, leaders are missing a key step. Without a science-driven…',
        publishedAt: '2026-11-10T11:04:20.000Z',
        durationSeconds: 1682,
        audioUrl:
          'https://audio.hbr.org/ideacast/20261109142610_825380-WhatCustomersReallyValueandWhyLeadersKeepGettingItWrong.mp3',
        artworkUrl: null,
      },
    ],
  },
];
