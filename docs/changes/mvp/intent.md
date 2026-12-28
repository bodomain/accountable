# Intent: the Accountable MVP

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## Proposed outcome

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. This first version, the MVP, is a complete sales CRM for one person, running on their own computer. Think of it as a private Salesforce that does the everyday CRM essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

### Workspace

The Dashboard opens first. Organizations, Contacts and Deals each have a searchable table and linked detail pages. Pipeline presents the same deals as ordered cards. A change in one view must appear in all affected views.

The following requirements capture interview decisions Q1–Q49. See the [implementation specification](../../spec.md) for screen behavior and acceptance examples.

## Dashboard and reporting

- **Q1, Q17–19** — Give overdue and today's follow-ups first priority on the landing page. Use calendar dates without times. Group unfinished items into Overdue, Today and Upcoming (tomorrow through seven days from today, inclusive). Later items enter Upcoming as time passes. Completing a follow-up removes it from the dashboard, records the completion date in history and allows reopening.
- **Q20–23** — Show a historical sales funnel. Count each deal once per stage actually entered, including its initial stage. Use its value on first entry. Skipped stages contribute nothing. Returning to a stage or editing the value later leaves the original contribution unchanged.
- **Q24–25** — Chart monthly wins and revenue for the current month and preceding eleven months. Count Won deals by actual close month. Reopening removes the win and revenue from that month. Winning again counts them in the new close month.
- Show open value and expected revenue (sum of value times probability for open deals). Include a line chart, a bar chart, a pipeline visualization and recent activity. Reflect changes immediately.

## Records and relationships

- **Q2, Q29** — Only the contact name is required. Default status to Lead. Leads are contacts with this status and share the same list. Support Qualified and Customer. Organization, email, phone and job title are optional. Allow filtering by status.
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

- **Q12–13** — Support creating, editing and deleting notes, calls and emails with a description, occurrence date and time, and optional follow-up. Show timelines newest first. Allow logging from either a contact or a deal. Show deal activities on the deal and on the main contact's timeline at the time of logging. Changing the main contact affects future entries only. Contact-only activities stay on that contact.
- Confirm every deletion and explain its impact on linked records before proceeding.

| Record | Deletion behavior |
| --- | --- |
| Organization (Q14) | Block while any deals remain. Require reassignment or deletion of those deals. Detach surviving contacts. |
| Contact (Q15) | Clear main-contact links. Keep deals and their history. Delete contact-only activities and their follow-ups. |
| Deal (Q16) | Delete its activities, stage history and follow-ups, including entries visible on contact timelines. Keep organizations and contacts. |

## Tables, forms and pipeline

- **Q34–35** — Search live across relevant fields, including linked organization and contact names, ignoring case. Support sorting by column headings, adding records and editing or deleting each row. Default to 25 rows per page with options for 50 and 100.
- **Q36, Q46** — Open create and edit forms in a side panel over the current view. Before discarding unsaved changes, offer to continue editing or discard.
- **Q37–39** — Insert new cards at the top without disturbing existing order. Show open value and expected revenue for the board and corresponding amounts for each column. Provide six columns with independently collapsible Won and Lost columns. Show deal name, organization, value, probability and close date. Highlight open deals past their expected date in both board and table.
- Allow drag-and-drop at any position within or across columns. Persist exact order. Immediately update stage, probability, column totals and open board totals for value and expected revenue.
- **Q47–49** — Show brief, self-dismissing success messages. On a failed move, restore the saved card position and totals and offer Retry to repeat the move. Explain empty states and offer a relevant action such as Create deal or Clear search.

## Presentation, sample data and operation

- **Q40–41** — Use light mode on laptop and desktop screens. The [brand guidelines](../../../.agents/skills/brand/SKILL.md) take precedence over general design guidance. Use English and US formatting throughout, for example `Dec 27, 2026` and `$12,345.67`.
- **Q42–43** — Seed 20 organizations, 50 contacts, 40 deals and 100 activities. Cover multiple industries, all statuses and stages, past wins and losses, future closes, late deals and upcoming and overdue follow-ups. Calculate dates relative to first initialization or explicit reset. Preserve existing data on ordinary launches.
- **Q44** — Before replacing all data, `npm run seed` must warn about data loss and require explicit terminal confirmation.
- **Q45** — Once both services are ready, `npm run dev` opens the dashboard in the default browser and prints the local URL in the terminal. Support macOS, Linux and Windows.

## Affected users and systems

- One salesperson, using Accountable on their own computer every day. The rest of the sales team joins later.
- No other systems are involved yet.

## Constraints

- Follow the [technology stack](../../TECH_STACK.md). The React frontend uses the local FastAPI JSON API. The backend persists changes to a SQLite file and seeds a new database once.
- Run the root npm scripts described in [project status](../../STATUS.md).
- It runs locally with one documented command that works on Mac, Linux and Windows, and needs no internet connection to use.
- Every change is kept: it's still there after a browser refresh, and every time the app starts it shows every change made before.
- One documented command resets the data to the sample data, to start again from scratch.
- Not in the MVP: sign-in, user accounts or several users; a dark mode or a layout for phones; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data.

## Success criteria

1. Someone non-technical can start Accountable with the one documented command, open it in a browser and land on the dashboard, with sample data on every screen.
2. Organizations, contacts (leads, qualified contacts and customers) and deals can each be added, found by searching, sorted, edited and deleted from their tables, and every change is still there after a refresh and after a restart. Deleting asks first. The reset command brings back the sample data.
3. Contacts can be filtered by status, and each record's page shows the records it's linked to.
4. Dragging a deal to another column on the pipeline changes its stage and its probability of close, and the deals list shows both. A card dropped anywhere in a column, including higher or lower in its own column, stays there after a refresh. The board's and the columns' totals and expected revenue change as soon as the card moves. A deal added in a column starts at that stage, and late deals stand out.
5. An activity or follow-up logged on a contact or deal appears in its timeline, newest first, and so does an entry for each change of stage. Unfinished follow-ups appear in Overdue, Today or Upcoming within the seven-day window.
6. The dashboard's figures match the data, and they reflect a deal marked won or a new follow-up.
7. Every screen is sharp, modern and professional, and follows the brand. The dashboard is visually stunning, with a line chart, a bar chart and a visual of the pipeline.
8. Before it's called done, someone has used it end to end in a real browser, the way a salesperson would: every section and every action above, each screen checked by eye, with no errors in the browser's console. Passing tests is necessary, but it isn't enough.
9. Run `npm test` with isolated databases. Verify dashboard calculations against the underlying records and confirm that tests leave user data untouched.

## Later releases

- Sign-in, several people sharing the same data, and a record of who did what are for a later intent.
- Supabase sign-in and database hosting and deployment to Render are deferred. The MVP runs only on the local computer.
