## Search

- **X1.** A search box in the top bar finds any organization, contact or deal by part of its name, in any case.
- **X2.** Results appear as you type, grouped as Organizations, Contacts and Deals, with up to 10 of each kind. Each result shows the record's name and kind, and a contact's or deal's organization. Clicking a result or pressing Enter on it opens the record.
- **X3.** Search matches names only, not other fields. An empty search shows no results; a search with no matches says "No matches." without showing an error. Characters such as `%` and `_` match themselves, not every name.
- **X4.** Arrow keys move through the results, Enter opens the highlighted one, Escape clears the search and closes the results, and clicking outside closes them.
- **X5.** Search ignores case and works the same on SQLite and Postgres, through SQLAlchemy Core with no raw SQL.
- **X6.** The search box is on every screen while signed in. It's hidden on the sign-in screen.
- **X7.** Top-bar search is separate from the tables' own search boxes (T2): it searches every record from the top bar and leaves each table's search, sort and page alone.

### Search box and results

The search box sits in the top bar between the sections and the initials button, as a rounded input in the page color with a search icon and the placeholder "Search organizations, contacts and deals". Results drop below it on the raised surface with a shadow, each group headed by its kind in a label, and each row showing the name in ink with the organization in muted ink. The highlighted result takes the page color. "No matches." appears in muted ink.
