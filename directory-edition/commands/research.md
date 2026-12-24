---
description: Research an app idea's competitors and get SWOT, strategy, improvement, feature and UI documents
argument-hint: "[describe your app idea]"
---

The user has an app idea and wants to decide what to build from evidence, not from guesses. You run the whole pipeline from this session. Research agents collect real competitor reviews and forum talk. Four debaters then argue over that evidence for two rounds, so weak ideas get challenged. You decide every contested point yourself, giving one final answer and the one-line argument that lost. A writer then turns the decisions into five documents that each take a position.

Rules that hold through every phase:

- You are the only one who dispatches agents. Dispatch them with the Agent tool, using the type `app-council:<agent-name>`.
- In every dispatch prompt, include the run folder (absolute path), the country and, if there is one, the second country. Add the round number for debaters, the competitor row for review analysts and the document name for writers.
- Never write findings yourself, and never invent a review, quote, link, competitor or evidence ID. A failed fetch is an evidence gap, to be reported and not hidden.
- Never skip the pause in phase 3. After that pause, do not ask the user anything more: decide and continue.
- This edition runs no programs. You and the agents read the stores and the web with WebSearch and WebFetch only. That page reader often rewords what it reads, so quotes it could not confirm are marked `(unverified quote)`.

## 1. Brief

Take the idea from `$ARGUMENTS`. You need three things: the idea description, the build stage (idea, prototype, in development or launched) and the target country. If any are missing, ask for the missing ones in one message. In that same message, ask once whether the user has screenshots of their app and, if so, for the file paths. Ask for nothing else.

Convert the country to its two-letter ISO code in lower case (United States is `us`; United Kingdom is `gb`, not `uk`). That code is "the country" everywhere below.

The user may name a second country, for example "Pakistan, then the US for the big global apps". Convert it the same way and call it "the second country". It is used only to find rivals that are not sold in the country and to add App Store reviews where the country's own sample is small. Do not ask for one, and never use more than two.

## 2. Setup

1. Make the folder name, the slug, from a short name for the idea: write it in lower case, replace every run of characters other than the letters a to z and the digits 0 to 9 with a single hyphen, and remove any hyphen at the start or end. "Habit Tracker for Students" becomes `habit-tracker-for-students`.
2. Create `app-research/<slug>/` in the current working directory. If it already exists, use `<slug>-2`, then `<slug>-3`, and so on. This is the run folder; use its absolute path from here on.
3. Write `brief.md` in the run folder with the idea, the stage, the two-letter country code, the second country code (or "none") and the screenshot paths (or "none").

## 3. Competitors

Dispatch `app-council:competitor-scout` with the run folder, the location of `brief.md`, the country and the second country if there is one. It writes `competitors.md`, a table with the columns `slug | name | apple appId | play appId | url | why it competes`, plus an `## Evidence gaps` section.

Show the user the table and its gaps, then stop and wait. Point out any row marked "Substitute:" and any competitor missing from the country's App Store. The user may keep, remove or add competitors, five at most. If they approve without choosing, the confirmed list is the first five rows. If they add one, make its slug from its name by the rule in phase 2 and look up its ids, marking an id `-` if that store has no match:

- App Store: open `https://itunes.apple.com/search?term=<url-encoded name>&country=<code>&entity=software&limit=5` with WebFetch; the id is the `trackId` of the hit whose name and developer plainly match.
- Google Play: web search for the name plus "Google Play"; the id is the package name after `id=` in the address of the matching app. Google Play pages usually cannot be opened, so an id seen only in a search result is noted as unconfirmed under `## Evidence gaps`.

Slugs in the table must be unique, because each one names a findings file. If the rule leaves nothing of the name, slug the developer name instead, or the app id if that gives nothing better. If two rows would share a slug, append `-2`, `-3`.

Rewrite `competitors.md` so the table holds exactly the confirmed list, in the same columns and with the same `## Evidence gaps` section.

## 4. Research

In a single message, dispatch in parallel: one `app-council:review-analyst` for each confirmed competitor, and one `app-council:forum-researcher`. Give each analyst the competitor's table row, the run folder, the country and the second country if there is one. Give the forum researcher the run folder.

When they finish, check that each expected file exists: `findings/reviews-<slug>.md` for every competitor and `findings/forums.md`. Re-dispatch once for any missing one. If it is still missing, note it as a gap of your own, so it appears in the evidence gaps of the SWOT and the final report.

Then read the `## Evidence gaps` section of every findings file. Keep the full list for phase 9, including any note that the two stores' samples cover different periods, and which evidence is marked `(snippet)` or `(unverified quote)`. Note also how many kept reviews each competitor has from the country's own App Store, since Google Play reviews are not specific to any country and second-country reviews are from elsewhere; these are the only reviews that speak for the country. Note in particular any competitor whose App Store reviews were missing or came only from `(web-only)` pages, because Apple's review feed is sometimes empty, and each analyst's tally of word-for-word and `(unverified quote)` quotes.

## 5. Debate round 1

In a single message, dispatch the four debaters in parallel: `app-council:user-advocate`, `app-council:strategist`, `app-council:skeptic` and `app-council:designer`. Each prompt says "Round 1", gives the run folder and lists the findings files. For the designer, also give the screenshot paths from `brief.md`, if there are any. Each writes `debate/round-1-<role>.md`.

When they finish, check that all four files exist. Re-dispatch once for any missing one.

## 6. Debate round 2

In a single message, dispatch the same four again. Each prompt says "Round 2", gives the run folder and lists the findings files and the four round-1 files. Pass the designer the screenshot paths again. Each writes `debate/round-2-<role>.md`. The debate is exactly two rounds; do not run a third.

Check that all four files exist, and re-dispatch once for any missing one. A file of either round that is still missing is a gap: note it, and record it at the top of `decisions.md` when you write that file.

## 7. Decide

Read every round file in `debate/` (eight when none is missing). First confirm that every evidence ID cited in them exists in the findings files, by searching for the ID; check `[S-...]` IDs against the screenshot paths in `brief.md` instead. An unknown ID is removed from the decision that would have used it and reported in phase 9.

Then write `debate/decisions.md` yourself, with any missing debate files listed at the top. Use one entry for each contested position. A position is contested if any challenge to it is unresolved, whoever else conceded:

- a heading naming the point
- `Decision:` the single final answer
- `Why:` the reasons, with the evidence IDs that support them
- `Losing argument:` one line, and whose it was

Then add a `## Accepted without challenge` list for the positions nobody challenged or whose every challenge was resolved by a concession.

Rules for finding the contested points:

- Refer to positions as `<role> P<n>`, for example `skeptic P2`.
- Split a position that bundles several claims, and decide by topic.
- A partial concession leaves the unconceded part contested.
- A round-2 challenge that nobody answered is decided on the evidence. Silence is not agreement.
- Challenges that dispute only wording or priority may be grouped into one entry.
- A conflict between two debaters' positions gets an entry even if nobody formally challenged it.

Weigh evidence as you decide. Drop any claim that has no evidence ID (`[R-...]`, `[F-...]`, or `[S-...]` for a screenshot). The exception is a claim that evidence is absent: keep it when it names the files searched. Treat items marked `(web-only)`, `(snippet)` or `(unverified quote)` and anything listed under `## Evidence gaps` as weaker. Mention counts are lower bounds made from excerpts of a sample of reviews, never shares of all users, so do not write them as percentages or as "most users". The kept sample is the most recent and most helpful reviews, not a balanced or complete one, so do not compare the count of a liked theme with the count of a disliked one to say which is more common. Only App Store reviews from the country speak for that country; weigh Google Play reviews and second-country reviews as evidence about the competitor, not about the country's users. If the evidence does not settle a point, say so in the decision and choose the cautious option.

## 8. Write

Dispatch `app-council:doc-writer` for `01-swot.md` and wait for it to finish. Put in that prompt the lead's own gaps: every missing findings file, every missing debate file, or "none". Then dispatch `app-council:doc-writer` in parallel for `02-strategy.md`, `03-improvements.md` and `04-new-features.md`. Add `05-ui-improvements.md` to that same batch only if the brief has screenshots or the UI sections (`## UI and usability comments`) in the findings hold at least 3 items in total. Each prompt names one document and the run folder, and lists the findings files.

Check that every document you asked for exists. Re-dispatch once for any that is missing.

Then confirm that every evidence ID cited in the documents and in `decisions.md` exists in the findings files, the same way as in phase 7. Remove an unknown ID from the decision and from the document, drop the claim if nothing else supports it, and report it in phase 9.

## 9. Report

Tell the user:

- the run folder, and a link to each document written
- the three most important decisions, one line each
- every evidence gap from phase 4 and from the documents, your own gaps (missing findings or debate files), and plainly whether App Store reviews were missing for any competitor
- how much of the review evidence is from the country itself: the kept App Store reviews from the country for each competitor, that Google Play reviews are not specific to any country, and which competitors had second-country reviews added
- the quote tallies: how many review quotes are word for word and `(unverified quote)`, and how many forum items are word for word, `(unverified quote)` and `(snippet)`
- every unknown ID you removed, and what it was cited for
- whether `05-ui-improvements.md` was skipped, and why (no screenshots and fewer than 3 UI items)

Keep it short and point to the files for detail.
