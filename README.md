# app-council

A Claude Code plugin that helps you decide what to build from evidence. Give it an app idea. Research agents collect competitor store reviews and forum posts, four debaters argue over that evidence for two rounds, the lead decides each contested point, and a writer turns the decisions into SWOT, strategy, improvement, feature and UI documents.

## Requirements

- Claude Code
- Node 20.18.1 or newer
- An internet connection

The Google Play dependency is installed with `npm` on the first run. If that fails, the run continues without Google Play reviews.

## Install

In Claude Code, install it from this repository:

```
/plugin install app-council --marketplace SubhaniKamran/app-council
```

To try a local copy without installing, start Claude Code with the plugin folder:

```
claude --plugin-dir <path to app-council>
```

## Two editions

This repository holds two editions of the plugin:

- **Full edition** (this folder). It fetches review samples with a Node script and checks quotes against the raw data. Install it with the line above.
- **Directory edition** (`directory-edition/`). It runs no programs, as the official plugin directory requires of publishers that are not Verified organizations. Agents read reviews through the page reader, so samples are smaller and quotes that could not be confirmed are marked `(unverified quote)`.

A change to the agents or the command has to be made in both.

## Usage

```
/app-council:research A habit tracker for students that links habits to the class timetable. Stage: prototype. Country: us.
```

Give the idea, the build stage (idea, prototype, in development or launched) and the target country. You may add a second country (for example "Pakistan, then the US"); it is used to find rivals not sold in the first one and to add App Store reviews where the first country has few. If one is missing, you are asked for it. You are also asked once whether you have screenshots of your app; if you do, give their file paths.

## What happens

1. **Brief.** Your idea, stage, country and screenshot paths are written down.
2. **Competitors.** A scout searches both stores and the web.
3. **Your pause.** You see the competitor list and can keep, remove or add entries, five at most. If you approve without choosing, the first five are used. This is the only planned stop after the brief.
4. **Research.** One agent per competitor fetches and analyses store reviews. Another searches forums.
5. **Debate, round 1.** A user advocate, a strategist, a skeptic and a designer each state positions.
6. **Debate, round 2.** Each challenges, defends and concedes.
7. **Decisions.** The lead settles every contested point and records the argument that lost.
8. **Documents.** A writer produces the documents. The UI document is skipped when there are no screenshots and the findings hold fewer than 3 UI comments.
9. **Report.** You get the documents, the three most important decisions and every evidence gap.

## Output

Each run gets its own folder under the directory you started Claude Code in:

```
app-research/<idea-slug>/
  brief.md
  competitors.md
  reviews/        raw review samples, one JSON file per app and store, plus a -retry file when an Apple fetch was retried and a -<country> file when a second country was added
  scratch/        helper scripts the review analysts wrote to count themes and check quotes
  findings/       reviews-<competitor-slug>.md and forums.md
  debate/         round-1-<role>.md, round-2-<role>.md, decisions.md
  01-swot.md
  02-strategy.md
  03-improvements.md
  04-new-features.md
  05-ui-improvements.md   only when written
```

Reviewer names are not stored.

## Limits

- Google Play reading uses an unofficial library (`google-play-scraper`) and can break.
- Apple reviews come from a public feed that holds about 500 reviews per sort order per country. Up to 300 are fetched per app, half most helpful and half most recent; the most recent also fill any shortfall of the most helpful.
- The Apple feed is intermittently empty or failing. The fetch is retried once; if that gives nothing, the run records a gap and falls back to web pages.
- At most 300 reviews are fetched per app and store. Of those, the agents read up to 75 positive, 75 negative and 30 mixed, with long reviews cut at 1500 characters. Mention counts in the documents are counts within that sample, not shares of all users.
- That sample is balanced by rating, so the counts do not show whether liking or disliking is more common.
- Only App Store reviews are specific to a country. Google Play returns the same reviews for any country, so those are not evidence about your target country.
- Reddit pages usually cannot be opened by the agents, so forum evidence can be thin. Hacker News comments are read word for word; quotes from other sites pass through a page reader that often rewords them, and are marked `(unverified quote)` unless they could be checked.
- A run with 3 competitors used about 18 agent runs and roughly half an hour.
- The documents are only as good as the evidence. The SWOT lists the gaps in that evidence, and the final report repeats them.

## Development

```
cd scripts
npm install
npm test
```
