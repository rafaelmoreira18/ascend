# 11. Weekly habits are judged by the week, not by the day

Status: accepted

## Context

A `weekly` habit promises a number of times per ISO week ("train three times"). The scope defines the
day ring as done over scheduled habits, and the perfect day as every scheduled habit done. Taken
literally, a weekly habit would be "scheduled" every day, and a Monday without training would spoil
Monday even when the week ends on target. The opposite reading, counting it as done every day once the
week is on track, makes the ring move for reasons the user cannot see.

## Decision

Weekly habits stay out of the day: they do not count in `summary.scheduled` or `summary.done`, never
block a perfect day and do not affect the day streak. They show their own progress (`weekCount` against
`target`) and their streak counts weeks. Their XP is awarded once per ISO week, on the day of the check
that reached the target; that day is derived from the logs, so undoing a check moves or removes the
award and there is never more than one per week.

The rule lives in `@ascend/domain` (`countsTowardDay`, `summarizeDay`, `weeklyAwardDay`) and is the same
on both sides.

## Consequences

- The ring and the perfect day are about daily commitments only, which is what they visibly measure.
- A user whose habits are all weekly never has a perfect day; the week streak is their signal.
- The web shows weekly habits in Today with a check and "n of target this week", outside the ring count.
