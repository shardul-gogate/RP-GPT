# Operating the tickets

How to read and update [TICKETS.md](../TICKETS.md). Read this before **changing** any status, checklist or ticket row. Jira is not used; TICKETS.md is the single source of truth for status, and [STORIES.md](../STORIES.md) is the specification.

**Statuses:** `Todo` · `In progress` · `In review` (PR open) · `Blocked` · `Done` (merged) · `Dropped`.

1. **One story at a time.** Across both tables (housekeeping and V2), at most one story is `In progress` or `In review`. Do not start the next until the current one is `Done`.
2. **Start a story.** Set `In progress` and fill in *Started* (`YYYY-MM-DD`). Create the branch named in the ticket (`feature/sNN-short-name`, or `feature/v2-sNN-short-name` for `V2-Sn` stories) from the base branch in STORIES.md §1. V2 stories are cut from `rpgpt-v2`. Commit the status change on the story branch as its first commit.
3. **While working.** Tick checklist items only when demonstrably met (a passing test, or seen working in the browser). If work stops on something outside the story, set `Blocked` with the reason in *Notes*, and clear it when resolved.
4. **Open the PR.** Set `In review` and add the PR link in the table.
5. **Finish.** In the story's own PR, before the squash-merge: tick every item, set `Done`, fill in *Merged*, and update **Stories merged**. Mark `Done` only when the merge gates in STORIES.md §1 pass. For a V2 story the "PR" is a local squash merge into `rpgpt-v2` (nothing is pushed, so *PR* stays empty); update the separate line **V2 stories merged: n of 11**. The V2 table also has a Size column (M or L, defined in [storying.md](storying.md)); it is set when the story is planned.
6. **Checklists vs. spec.** The checklist under each ticket is the tick-off copy of the acceptance criteria. If it disagrees with STORIES.md, STORIES.md wins; fix both in the same commit.
7. **Anything that is not a planned story** goes under *Other tickets* in TICKETS.md with the next free ID (`B-nnn` bug, `X-nnn` backlog idea). A bug in a `Done` story gets a `B-` ticket.
8. **Keep it truthful.** The table must match reality at every merge.
9. **At the start of a session,** read the Status table and tell the user which story is current and which is next.
