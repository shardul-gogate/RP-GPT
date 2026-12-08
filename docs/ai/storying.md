# Writing and changing stories

How stories in [STORIES.md](../STORIES.md) are shaped and changed. Read this before **adding, splitting, re-ordering or re-sizing** a story. Status lives in [TICKETS.md](../TICKETS.md); update rules are in [ticketing.md](ticketing.md).

## What a story is

- **One working change, delivered as a vertical slice:** UI, backend and tests together. No separate "tests" story, except where a story's whole purpose is to add test infrastructure (S5).
- **Linear.** Stories are ordered and each depends only on earlier ones. After every story the app still runs and earlier stories still work.
- **Testable on its own,** by a person (the acceptance list) and by the gates in STORIES.md §1.

## Shape of every story

| Part | Content |
|---|---|
| Title line | `### Sn: Name` |
| **Problem** | What is wrong or missing, with the files involved |
| **Scope** | What changes, and what does not |
| **Acceptance** | Observable behaviour, written so each item can be tested |
| **Depends on** | Earlier story IDs, if any |

## Sizing

Keep a story small enough to finish and merge in one branch. Sizes in the V2 tables: **S** under half a day, **M** about a day, **L** several days (still one branch; split an L story if it cannot be demoed part way). If it grows, split it along a working boundary (something usable after the first half), not along layers.

## Changing stories

1. **Adding:** take the next free ID (`Sn` for housekeeping stories; Version 2 stories use `V2-Sn`, with a letter suffix such as `V2-S2a` when a story is split), place it where its dependencies allow, and add its section to STORIES.md (§2, or §3 for V2) and its row, checklist and ticket to TICKETS.md in the same commit.
2. **Splitting or re-ordering:** keep the chain consistent across the order line in STORIES.md §1 and the order line and table in TICKETS.md. Never reorder a story that is `In progress` or `Done`.
3. **Changing acceptance criteria:** update STORIES.md and the TICKETS.md checklist in the same commit.
