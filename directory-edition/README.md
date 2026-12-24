# app-council

A Claude Code plugin that helps you decide what to build from evidence. Give it an app idea. Research agents read competitor store reviews and forum posts, four debaters argue over that evidence for two rounds, the lead decides each contested point, and a writer turns the decisions into SWOT, strategy, improvement, feature and UI documents.

This is the directory edition. It runs no programs: the agents read the stores and the web through Claude's own web search and page reader. The full edition, which fetches larger review samples with a script and checks quotes against the raw data, is at https://github.com/SubhaniKamran/app-council.

## Requirements

- Claude Code
- An internet connection

## Usage

```
/app-council:research A habit tracker for students that links habits to the class timetable. Stage: prototype. Country: us.
```

Give the idea, the build stage (idea, prototype, in development or launched) and the target country. You may add a second country (for example "Pakistan, then the US"); it is used to find rivals not sold in the first one and to add App Store reviews where the first country has few. If one is missing, you are asked for it. You are also asked once whether you have screenshots of your app; if you do, give their file paths.

## What happens

1. **Brief.** Your idea, stage, country and screenshot paths are written down.
2. **Competitors.** A scout searches both stores and the web.
3. **Your pause.** You see the competitor list and can keep, remove or add entries, five at most. If you approve without choosing, the first five are used. This is the only planned stop after the brief.
4. **Research.** One agent per competitor reads and analyses store reviews. Another searches forums.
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
  reviews/        notes-<competitor-slug>.md, the reviews each analyst read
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

- Reviews are read through a page reader that returns only short excerpts (about 120 characters per passage) and can reword. No review is read in full, so mention counts are lower bounds. A quote is treated as word for word only when a second read of the page returned the same wording; every other quote is marked `(unverified quote)`.
- App Store reviews come from Apple's public feed: up to about 200 per app and country, the most recent and the most helpful. The feed is often empty on the first try; pages are tried up to three times, and when the feed gives nothing the run records a gap and falls back to the few reviews featured on the app's store page.
- Google Play pages usually cannot be read by the page reader, so expect no Google Play reviews.
- Mention counts in the documents are counts within the reviews that were read, not shares of all users.
- Reddit pages usually cannot be opened by the agents, so forum evidence can be thin.
- The documents are only as good as the evidence. The SWOT lists the gaps in that evidence, and the final report repeats them.
