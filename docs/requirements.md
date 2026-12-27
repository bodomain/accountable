# Accountable MVP requirements

This document supplements [the product intent](intent.md) and [technical constraints](TECH_STACK.md). Q numbers refer to the interview. Q50 selected this separate English document.

Accountable is an offline, single-user sales CRM for desktop and laptop browsers. Provide Dashboard, Organizations, Contacts, Deals and Pipeline. Persist all changes locally across refreshes and restarts. Keep the scope exclusions and acceptance criteria in the intent.

## Dashboard and reporting

- **Q1, Q17–19** — Give overdue and today's follow-ups first priority on the landing page. Use calendar dates without times. Group unfinished items into Overdue, Today and Upcoming (tomorrow through seven days from today, inclusive). Later items enter Upcoming as time passes. Completing a follow-up removes it from the dashboard, records the completion date in history and allows reopening.
- **Q20–23** — Show a historical sales funnel. Count each deal once per stage actually entered, including its initial stage. Use its value on first entry. Skipped stages contribute nothing. Returning to a stage or editing the value later leaves the original contribution unchanged.
- **Q24–25** — Chart monthly wins and revenue for the current month and preceding eleven months. Count Won deals by actual close month. Reopening removes the win and revenue from that month. Winning again counts them in the new close month.
- Include a line chart, a bar chart, a pipeline visualization, open value, expected revenue and recent activity. Reflect changes immediately.

## Records and relationships

- **Q2, Q29** — Only the contact name is required. Default status to Lead. Support Qualified and Customer. Organization, email, phone and job title are optional. Allow filtering by status.
- **Q32–33** — Only the organization name is required. Website, industry and notes are optional. Suggest existing industries while allowing new free-text values.
- **Q28** — Warn on matching contact email addresses or organization names. Allow saving anyway.
- **Q3, Q26–27** — Every deal requires an organization. Its optional main contact must belong to that organization. Before moving a contact to another organization, confirm removal from affected deals. Preserve deal history.
- **Q30–31** — Require deal name, organization and USD value. Accept zero or more with up to two decimal places. Expected close date is optional. Populate stage and probability automatically. Creating a deal in a pipeline column selects that stage.
- Show linked contacts and deals on organization pages, the organization and timeline on contact pages, and details and timeline on deal pages.

## Deal lifecycle

**Q6–7** — Use these defaults on creation and on every stage change.

| Stage | New | Qualified | Proposal | Negotiation | Won | Lost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Probability | 10% | 25% | 50% | 75% | 100% | 0% |

- Allow manual overrides in every stage, including Won and Lost. Retain the override until the stage changes. Reordering within a stage preserves it.
- **Q8** — Won contributes full value to revenue and Lost contributes zero, regardless of probability. Open expected revenue is the sum of each open deal's value multiplied by its probability.
- **Q4–5** — Winning automatically sets the main contact's status to Customer if present. Reopening leaves that status unchanged.
- **Q9–11** — Allow any stage transition, including skipping, moving backward and reopening. Record every change in the deal timeline and dashboard activity. On entering Won or Lost, default the editable actual close date to today. Keep the expected date separately. Reopening clears the actual date, restores use of the expected date and preserves the earlier closure in history.

## Activities and deletion

- **Q12–13** — Support creating, editing and deleting notes, calls and emails with a description, occurrence date and time, and optional follow-up. Show timelines newest first. Show deal activities on the deal and on the main contact's timeline at the time of logging. Changing the main contact affects future entries only. Contact-only activities stay on that contact.
- Confirm every deletion and explain its impact on linked records before proceeding.

| Record | Deletion behavior |
| --- | --- |
| Organization (Q14) | Block while any deals remain. Require reassignment or deletion of those deals. Detach surviving contacts. |
| Contact (Q15) | Clear main-contact links. Keep deals and their history. Delete contact-only activities and their follow-ups. |
| Deal (Q16) | Delete its activities, stage history and follow-ups, including entries visible on contact timelines. Keep organizations and contacts. |

## Tables, forms and pipeline

- **Q34–35** — Search live across relevant fields, including linked organization and contact names, ignoring case. Support sorting by column headings, adding records and editing or deleting each row. Default to 25 rows per page with options for 50 and 100.
- **Q36, Q46** — Open create and edit forms in a side panel over the current view. Before discarding unsaved changes, offer to continue editing or discard.
- **Q37–39** — Insert new cards at the top without disturbing existing order. Provide six columns with independently collapsible Won and Lost columns. Show deal name, organization, value, probability and close date. Highlight open deals past their expected date in both board and table.
- Allow drops at any position within or across columns. Persist exact order. Immediately update stage, probability, column totals and open board totals for value and expected revenue.
- **Q47–49** — Show brief, self-dismissing success messages. On a failed move, restore the saved card position and totals and offer Retry to repeat the move. Explain empty states and offer a relevant action such as Create deal or Clear search.

## Presentation, sample data and operation

- **Q40–41** — Follow Accountable's brand guidelines in light mode. Use English and US formatting throughout, for example `Dec 27, 2026` and `$12,345.67`.
- **Q42–43** — Seed 20 organizations, 50 contacts, 40 deals and 100 activities. Cover multiple industries, all statuses and stages, past wins and losses, future closes, late deals and upcoming and overdue follow-ups. Calculate dates relative to first initialization or explicit reset. Preserve existing data on ordinary launches.
- **Q44** — Before replacing all data, `npm run seed` must warn about data loss and require explicit terminal confirmation.
- **Q45** — Once both services are ready, `npm run dev` opens the dashboard in the default browser and prints the local URL in the terminal. Support macOS, Linux and Windows.

## Acceptance

Run `npm test` with isolated test data. Exercise all workflows in a real browser, inspect each screen visually and check for console errors. Verify persistence after refresh and restart, reset behavior and dashboard calculations against the underlying records.
