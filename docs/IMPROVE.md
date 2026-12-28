# Improve the harness

Run this at Deploy, after the review fixes and before the merge. It changes only the harness. If review findings are still open, say so first and leave them to the review fixes.

1. Look at what went wrong on this change: the review's findings, what the person corrected and what the checks caught. Look in:
   - the review's report and the review sections of docs/STATUS.md
   - the hook results and failed checks, and anything the agent says it got wrong
   - the person's corrections from the change's notes. Don't read raw session transcripts or tool output, and never quote a person's messages verbatim in repository files
2. For a mistake that has happened twice, in this change or across changes, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead. Check Seen once below for earlier times.
3. Add each mistake that has happened only once to Seen once, with the change it came from and the fix you'd make if it comes back. Take out any that became a rule.
4. Remove anything out of date, in the harness docs and in docs/STATUS.md, such as a finding still marked open after it was fixed.
5. Say in docs/STATUS.md what this run changed.
6. Improve this file, so that the next round makes a better change. Keep this as the last step.

## Seen once

- **dark-mode, lost work:** while proving a test fails, `git checkout --` restored a file from the last commit and wiped the new code in it. The owner commits at the end, so the tree holds work git doesn't have. Fix if it comes back: undo a deliberate break by reverting your own edit or from a copy, never through git.
- **dark-mode, wrong baseline:** the plan said to compare light mode with `main`, but the local `main` has no app. The build used the commit the branch started from. Fix if it comes back: plans name an explicit commit hash as the baseline — the last commit before the change that contains the app — not `git merge-base` with `main`, which in this repository points to a commit with no app.
- **dark-mode, test data clash:** two end-to-end tests on the same worker added a deal with the same name, and one found the other's. Fix if it comes back: each test names its records after itself.
