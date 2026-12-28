# Spec: Accountable

This file summarizes Accountable as it is today: the problem it solves and what it does. The requirements and design detail are in `docs/specs/`, one file per product area. A change edits this file and the area files it affects on its branch, so that once the change is merged, they describe the product with that change in it. Each change's own intent and plan are in `docs/changes/<branch name>/`.

The look is set by [Visual design](specs/design.md#visual-design) and the [design reference](specs/design.md#design-reference), `docs/mockups/4-chosen-design.html`. The stack is in `docs/TECH_STACK.md`.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for one person, running on their own computer: a private Salesforce that does the everyday CRM essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

**Who uses it:** one salesperson, using Accountable on their own computer every day with their own real data. They start from the sample data to look around, then clear it and type in their own records. The rest of the sales team joins later. No other systems are involved yet.

**Five sections:**

| Section | What it's for |
|---|---|
| Dashboard | The landing page: how sales are going at a glance, and what needs doing next |
| Organizations | The companies we do business with, each with its contacts, its deals and a combined timeline |
| Contacts | The people we deal with, including leads and customers, each with a timeline |
| Deals | The potential sales, each with its stage, value, close date and timeline |
| Pipeline | The deals as cards on a board, one column per stage, moved by dragging |

**Four kinds of record:**

- **Organization:** a company we do business with. It has many contacts and many deals.
- **Contact:** a person we deal with, at an organization, with a status of lead, qualified or customer.
- **Deal:** a potential sale, with an organization and a main contact, moving through six stages.
- **Activity:** a note, call or email that happened, or needs to happen, with a contact or a deal, with an optional follow-up date.

**Not in Accountable yet:**

- Sign-in, user accounts, several people sharing the same data, or a record of who did what
- Reaching Accountable from anywhere but the computer it runs on
- A layout for phones
- Following the device's own dark mode setting
- AI features
- Email, calendar or phone integrations
- Currencies other than US dollars
- Reports beyond the dashboard
- Tags or custom fields
- Changing the pipeline stages
- Importing, exporting or backing up data
- Undo

## Index

The detail is in `docs/specs/`, one file per product area:

| Area | File | Covers |
|---|---|---|
| Terms | [docs/specs/terms.md](specs/terms.md) | Terms, stages and usual probabilities |
| App shell and theme | [docs/specs/app-shell.md](specs/app-shell.md) | App shell rules (N1–N6), light and dark mode (L1–L5), the shell screen |
| Records | [docs/specs/records.md](specs/records.md) | Tables (T1–T10), adding and editing (F1–F12), deleting (D1–D3), record pages (R1–R5), and their screens |
| Deals and pipeline | [docs/specs/deals.md](specs/deals.md) | Stage changes (S1–S9), pipeline (P1–P11), the pipeline screen |
| Activities and timelines | [docs/specs/activities.md](specs/activities.md) | Activities and timelines (A1–A6) |
| Dashboard | [docs/specs/dashboard.md](specs/dashboard.md) | Dashboard (H1–H9) and its screen |
| Sample data | [docs/specs/sample-data.md](specs/sample-data.md) | Sample data (M1–M6) |
| Architecture | [docs/specs/architecture.md](specs/architecture.md) | Architecture, layout rules, libraries |
| Backend | [docs/specs/backend.md](specs/backend.md) | Data model, backend rules, API |
| Frontend | [docs/specs/frontend.md](specs/frontend.md) | Frontend design |
| Design | [docs/specs/design.md](specs/design.md) | Visual design, color tokens, type, shapes, charts, motion, words, design reference |
| Operations | [docs/specs/operations.md](specs/operations.md) | Running and keeping data (C1–C7), commands and first run |
| Quality | [docs/specs/quality.md](specs/quality.md) | Quality (Q1–Q4) |
| Security | [docs/specs/security.md](specs/security.md) | Security |
| Testing | [docs/specs/testing.md](specs/testing.md) | Testing |
