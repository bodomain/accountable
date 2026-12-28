# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Compare the review findings with the checks that passed before review. Identify the affected states or surfaces the checks missed. When reviewing a shared UI change, include loading, failure and keyboard workflows affected by it.
2. For a mistake that has happened twice, add a regression to the existing check suite if it can reproduce the failure. Run the check that exercises it. Use `npm run check` for browser regressions because the quick check skips Playwright. For recurring mistakes that need human judgment, update [AGENTS.md](../AGENTS.md) or the [review policy](REVIEW.md), or suggest a change to the [coding standards](STANDARDS.md).
3. Correct stale guidance about the change. Record what the regression checks now cover in [project status](STATUS.md).
4. Update this guide last with what would have surfaced the problem sooner.
