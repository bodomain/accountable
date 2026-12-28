# Accountable product specification

This document defines the current product, including its workflows, business rules and runtime. See the [technology stack](TECH_STACK.md) and [brand guidelines](../.agents/skills/brand/SKILL.md) for supporting conventions.

## Problem

A small business tracks customers and sales across spreadsheets, inboxes and people's memory. This makes it hard to see which companies it works with, who its contacts are, which deals are in the pipeline, what happened last with a customer and what needs doing next.

## Product scope

Accountable is a sales CRM for one salesperson on their own computer. It brings organizations, contacts, deals, activity history and follow-ups into one workspace. The dashboard opens first and summarizes work due and sales activity. The records and pipeline views share the same data, which persists across refreshes and restarts. After setup, the app works offline.

The product uses a desktop layout with light and dark modes, English and US dollars, and six fixed pipeline stages. Accounts, shared access, hosting, ERP, AI, integrations, mobile layouts, import and export, custom fields, tags and reports beyond the dashboard are outside the current scope.

## Application shell

A persistent left navigation rail links to Dashboard, Organizations, Contacts, Deals and Pipeline. Show the selected section by name and icon with a filled background. Put the page title and primary action above the content. Browser Back restores the previous list, search, filters, sort and page. Record names link to detail pages.

A keyboard-accessible toggle switches between light and dark mode on every page, including record details. Keep it available while the workspace loads and if loading fails. Place it after the page action when one is available. The page background and base text follow the selected mode. Screen, control, overlay and chart colors are covered by later phases of the [dark mode plan](changes/dark-mode/plan.md). The browser restores the saved choice before the workspace renders. A missing or invalid choice or unavailable browser storage defaults to light. The device's appearance setting has no effect on the app's mode. Preserve the existing light appearance apart from the toggle.

At 1280 × 800 the first dashboard viewport must show overdue and today's work without scrolling. Keep the page width stable. Allow horizontal scrolling inside the board and wide tables. Use a 24 px page inset, 16 px panel gaps and 16 px corner radii. Use whitespace and surface color to separate panels. Avoid panel outlines, colored edge strips, top rules and gradients.

### Visual language

Bundle fonts locally for offline use. Use Instrument Sans for headings and body, JetBrains Mono for numbers, identifiers and code, and Instrument Serif only for occasional editorial accents. Use 28 px page headings, 18 px section headings and 14–16 px body text. Right-align monetary columns and use tabular figures.

| Role               | Fill                                                       | Foreground         |
| ------------------ | ---------------------------------------------------------- | ------------------ |
| Light surfaces     | Mist gray `#F0F4F5` page, white `#FFFFFF` panels and cards | Midnight `#073B4C` |
| Dark surfaces      | `#04232E` page, black `#000000` panels and cards           | Sea Mist `#CDD8DB` |
| Primary action     | Sea Green `#06D6A0`                                        | Midnight           |
| Secondary emphasis | Marigold `#FFC145`                                         | Midnight           |
| Third series       | Coral `#F78C6B`                                            | Midnight           |
| Information        | Cerulean `#118AB2`                                         | White              |
| Alert              | Raspberry `#EF476F`                                        | White              |
| Dark navigation    | Midnight                                                   | Sea Mist `#CDD8DB` |

Define theme colors in one shared set of tokens and use those tokens throughout the interface and charts. Use Midnight for small labels on white and Sea Mist for small labels on dark surfaces. Where Sea Green or Marigold is used as text, use a darker shade on light surfaces and a lighter shade on dark surfaces. Pair alerts with a symbol and readable text, such as a white clock on Raspberry beside an “Overdue” label in the current mode's text color. Give keyboard focus a visible ring in both modes.

For adjacent chart series use Sea Green, Marigold, Coral, Cerulean, then Raspberry. Apply the current mode to charts, including plot surfaces, axes, gridlines, labels, legends and tooltips. Keep text readable in both modes. Provide text equivalents for charts and a keyboard alternative to dragging.

Use short business English without exclamation marks. Format money as $12,345.67, dates as Dec 27, 2026 and probabilities as 75%. Include the currency symbol in totals, tooltips and axis labels. Use “No close date” for missing dates.

## Screens

### Dashboard · /

Use the [Focus dashboard](mockups/focus-dashboard.html) as the light-mode visual reference ([screenshot](mockups/focus-dashboard.png)). Keep its compact navigation rail, follow-ups on the left and pipeline summary with a stage distribution ring on the right. Use Midnight for the summary in light mode. Place the monthly charts below, followed by the funnel and recent activity.

1. Put Follow-ups first. Show Overdue and Today side by side, with Upcoming alongside or immediately below. Each row links to the source contact or deal and shows the due date, description and “Mark done”. Sort earliest due first. Keep each group independently scrollable when long.
2. Show open pipeline value and expected revenue above a four-stage distribution of current open value. Each ring segment links to the corresponding board column and can be activated by pointer or keyboard.
3. Align a monthly revenue line chart and a monthly deals-won bar chart on the same twelve months, oldest first. Include zero months and exact values on focus or hover.
4. Draw the historical funnel as labeled horizontal bars scaled to the largest stage value. Show Won and Lost as separate outcomes. Allow later bars to exceed earlier ones because deals can skip stages or change value.
5. Show recent manual activities and stage changes newest first, with time and source link. Display a shared deal activity once.

### Record lists and details

| Route          | Columns in display order                                                | Detail content at /:id under the list route                   |
| -------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------- |
| /organizations | Name, industry, website                                                 | Details, notes, linked contacts and deals                     |
| /contacts      | Name, organization, job title, email, phone, status                     | Contact details, organization link, timeline and Log activity |
| /deals         | Name, organization, main contact, stage, value, probability, close date | All fields, both dates, timeline and Log activity             |

Each table offers search, sortable data headings, Add, row Edit and Delete, and page sizes 25 (default), 50 and 100. Search case-insensitively as the user types across displayed values and linked names. Combine contact status with search. Filter and sort before pagination, break ties by ID and reset to page one when filters change. Distinguish an empty collection (“Create deal”) from zero results (“Clear search”).

Open create and edit forms in a right drawer. Keep the underlying view in place, focus the first field and return focus to the trigger on close. On unsaved dismissal, including Escape or a backdrop click, offer “Keep editing” and “Discard changes”. Keep invalid input visible with field-level errors. Show a short self-dismissing confirmation after success. On failure retain input and explain how to retry.

### Pipeline · /pipeline

Use the [Focus pipeline](mockups/focus-pipeline.html) as the light-mode visual reference ([screenshot](mockups/focus-pipeline.png)). Keep the compact navigation rail, full-width summary with the stage distribution ring, and six shaded columns with deal cards and probability bars. Use Midnight for the summary and white for deal cards in light mode.

Keep six ordered columns. Won and Lost collapse independently. Each header retains its stage name, count, value, expected amount and Add action. The board summary includes open deals only. Show deal name, organization, value, probability and applicable close date on cards. Mark overdue deals identically here and in the deals table.

Add at the top of the selected column. Support dropping before, between or after cards and into empty columns. Offer the same destinations through a keyboard-operated Move action. Remove the moving card before calculating its final zero-based index. Show the insertion point while dragging. Stage edits from the drawer place the deal at the top of its destination.

Immediately preview both column totals, board totals and card changes. Save the move as one transaction. On failure restore the previous order, fields and totals. Offer “Retry” with the original destination. If the response was lost, reload authoritative state before replaying to avoid duplicate history.

## Data and business rules

The backend owns the local SQLite file. Use SQLAlchemy Core without raw SQL for all database operations, including seeding and reporting. Enable foreign keys for every connection. Record IDs increase per table and are never reused after deletion or reset. Use integer USD cents, decimal percentages from 0 through 100 and ISO calendar dates. Store event timestamps in UTC and display them in local time. Recalculate date groups at local midnight and when the browser regains focus.

| Entity       | Required data                                                                              | Optional data and validation                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Organization | Nonblank name                                                                              | Website, notes and free-text industry with suggestions from existing values                                                                               |
| Contact      | Nonblank name, status defaulting to Lead                                                   | Email, phone, job title, organization. Other statuses are Qualified and Customer                                                                          |
| Deal         | Nonblank name, organization, value, stage, probability, position                           | Main contact from the same organization, expected date, actual date for closed deals. Accept zero and reject negatives or more than two fractional digits |
| Activity     | Note, Call or Email, description, occurrence timestamp and a single owning deal or contact | Contact at logging for deal entries, follow-up date and completion date                                                                                   |
| Stage event  | Deal, destination, entry timestamp, entry value in cents                                   | Previous stage absent on creation. Preserve closure date on historical closure events                                                                     |

Trim input. Warn on case-insensitive matches for nonempty contact email or organization name, excluding the edited record. Offer “Save anyway”. Enforce relationship rules on the server. Confirm before removing incompatible main contacts when a contact or deal changes organization. Cancel leaves all records unchanged. Returning to the original organization in a deal form before saving restores its saved main contact.

### Stage changes

| Stage               | New | Qualified | Proposal | Negotiation |  Won | Lost |
| ------------------- | --: | --------: | -------: | ----------: | ---: | ---: |
| Default probability | 10% |       25% |      50% |         75% | 100% |   0% |

New deals default to New outside the board and to the selected column's stage on the board. The form applies the selected stage's probability even when the user switches away and back before saving. Record initial stage and value for the funnel. Permit any transition. Apply these steps atomically for both drawer edits and board moves.

1. Validate the destination and links. Persist the final order of both affected columns. Same-stage moves change order only.
2. On stage change replace any override with the destination default. Permit subsequent manual overrides in every stage. Use the saved value at entry when stage and value change together.
3. Entering Won or Lost sets an editable actual close date, defaulting to today. Preserve the expected date. Won sets the current main contact to Customer when present. Apply these rules to deals created closed as well.
4. Reopening clears the current actual date and retains the historical closure and customer status. Display actual date for closed deals and expected date for open deals. Only open deals with an expected date before today are overdue.
5. Append one system event per transition, such as “Moved from Proposal to Negotiation”. Show it on the deal timeline and dashboard. Keep system events separate from editable notes, calls and emails.

### Activities and follow-ups

A deal activity appears on the deal and on the contact captured when logged. Editing the entry changes both views. Saving an edit with the occurrence time unchanged preserves the original timestamp, including seconds and fractional seconds. Changing the main contact never transfers prior entries. Contact-only activities stay on the contact. Sort timelines by occurrence time descending with ID as tie-breaker.

An incomplete follow-up belongs to Overdue before today, Today on today's date, or Upcoming from tomorrow through day seven inclusive. Keep later items on the timeline until they enter the window. Marking done stores today's date and removes the dashboard row. Reopening clears completion and re-evaluates the date group.

### Deletion

The confirmation dialog shows affected counts and consequences. The API returns a revision with the impact preview and requires it on confirmation. If the record or its deletion impact has changed, the dialog refreshes the preview and requires confirmation again. Each confirmed deletion runs in one transaction.

- Block organization deletion while any deals remain, including closed deals. Otherwise detach contacts and retain their records.
- Deleting a contact clears main-contact links and historical contact references. Keep deal-owned activity and stage history. Delete contact-owned activities and their follow-ups.
- Deleting a deal removes its events, activities and follow-ups from all views. Keep contacts and organization.
- Deleting a manual activity removes its follow-up and all timeline appearances.

### Calculations

Compute summaries from all persisted records independently of pagination. Refresh affected lists, timelines and charts after successful writes.

| Measure               | Rule                                                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open value            | Sum values in New, Qualified, Proposal and Negotiation                                                                                                                          |
| Open expected revenue | Sum value × probability / 100 across open deals. Round each displayed aggregate once to cents, half up                                                                          |
| Column amounts        | Sum face values per stage. Use weighted amounts for open columns, full value for Won and zero for Lost regardless of overrides                                                  |
| Monthly results       | Group current Won deals by actual close month. Count deals and sum full values. Reopening removes the prior contribution. Winning again contributes only in the new close month |
| Historical funnel     | Across retained history select the earliest event per deal and stage, then sum its entry value by stage. Ignore skipped stages and later visits                                 |

## Runtime and API

| Location            | Responsibility                                                                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Root `package.json` | Target Node.js 26 and support Node.js 24 or later. Register `frontend/` as an npm workspace. Provide cross-platform dev, test and seed scripts. |
| `frontend/`         | React, TypeScript and Vite. Read and write business data exclusively through the backend JSON API.                                              |
| `backend/`          | FastAPI on Python 3.12. Use uv for dependency management and Python commands with `pyproject.toml` and `uv.lock` at the repository root.        |
| `e2e/`              | Playwright Test browser workflows using installed Google Chrome.                                                                                |

Both services bind to loopback and serve runtime assets locally. Vite serves files from the frontend and its dependencies, and does not serve the SQLite database file. Use mature libraries for grids, charts and drag-and-drop.

Use the existing dependencies for theme switching and chart styling.

Under `/api`, expose JSON collection GET and POST plus item GET, PATCH and DELETE for organizations, contacts, deals and activities. List responses include items and total matching count. Provide GET dashboard and pipeline summaries, GET timelines under contact and deal items, GET deletion impact under each item, PATCH activity completion and POST deal moves with destination stage and index. Use the same lifecycle logic for every write path. Return field errors for invalid input and a conflict with affected counts for blocked deletes or links requiring confirmation.

- `npm run dev` starts both services on macOS, Linux and Windows. Once ready, print the local URL and open the dashboard in the default browser.

## Sample Data

Populate a new SQLite database with realistic, linked records so every screen has useful content on first launch.

| Record type       | Count | Coverage                                                                                                         |
| ----------------- | ----: | ---------------------------------------------------------------------------------------------------------------- |
| Organizations     |    20 | Several industries, with linked contacts and deals                                                               |
| Contacts          |    50 | Lead, Qualified and Customer                                                                                     |
| Deals             |    40 | All six stages, including wins and losses in past months, open deals due in future months and overdue open deals |
| Manual activities |   100 | Notes, calls and emails on contacts and deals, with unfinished follow-ups in Overdue, Today and Upcoming         |

Generate initial stage entries and subsequent transitions separately from the 100 manual activities. Keep each deal's history consistent with its current stage so the historical funnel and timelines agree.

### First launch and reset

- Calculate dates relative to the local calendar date on first initialization and each confirmed reset.
- Preserve all records and dates on refresh and normal restart, even if the user has deleted every record.
- `npm run seed` warns that all data will be replaced. Type `RESET` in the terminal to confirm. Any other input leaves the database unchanged.

## Acceptance checks

On every branch push, GitHub Actions scans the full Git history for secrets before setting up Node.js and uv and running `npm run check:quick`.

Run `npm test` from the repository root with no services running. Run all suites and return a nonzero exit code if any suite fails.

- Use Vitest for frontend units including form validation, date grouping and board rollback.
- Use pytest through uv for backend lifecycle rules, transaction integrity, reporting and seed behavior.
- Use `@playwright/test` in `e2e/` with the installed Google Chrome. Start both services automatically with isolated storage and stop them after the run. Suppress the interactive browser launch during tests.
- Give tests dedicated database files, including restart and reset checks. Never open or reset the user's database during tests.
- Include a browser test that switches to dark mode, reloads the page and verifies that dark mode is still active.

Verify the following with controlled fixtures.

| Scenario                                                                                            | Expected result                                                                                                                    |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Create a $10,000.00 New deal, skip to Proposal at $15,000.00, return to New, then win at $12,000.00 | Funnel shows New $10,000.00, Qualified $0.00, Proposal $15,000.00 and Won $12,000.00. Revenue is $12,000.00 even at a 20% override |
| Reopen that win in Negotiation                                                                      | Prior monthly win disappears. Expected revenue is $9,000.00. Customer status and historical win remain                             |
| Move a card with a 33% override within a column, reload, then fail a cross-column move and retry    | Exact order and override survive reload and rollback. Retry applies the new stage default and writes one transition                |
| Log a call with contact A, switch to B, then edit the call                                          | A and the deal show the edit. B sees only subsequent entries                                                                       |
| Set due dates yesterday, today, +7 and +8 days                                                      | First three appear in separate groups. Last enters Upcoming tomorrow. Completion and reopening update history and dashboard        |
| Cancel reset, restart, then confirm reset                                                           | Edits survive cancellation and restart. Confirmed reset restores seed counts and relative dates                                    |

Before release, run `npm run check` from the repository root. Use every section and action in a real browser, including search, pagination, duplicate warnings, deletion consequences and keyboard moves. Verify the theme toggle on every page. Inspect each screen in both modes against the brand and check text readability, including chart labels and tooltips. Verify offline fonts and loading, empty and error states, and check the console for errors. Record results separately from this specification.
