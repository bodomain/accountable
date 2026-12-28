## Sign-in and accounts

- **U1.** Accountable uses Supabase Auth with an email and password. The browser holds only the Supabase URL and publishable key; the database connection string and any secret stay on the server.
- **U2.** There's no sign-up page, no Google sign-in, no magic link and no password reset. People are added in Supabase's dashboard, and sign-ups are turned off in the Supabase project.
- **U3.** Signed out, every page and record address shows the sign-in screen instead of the app, and every API route refuses the request. Signed in, everything works as before.
- **U4.** The sign-in screen has an Email box, a Password box and a Sign in button. Errors appear beside the form in plain words, including when Supabase can't be reached.
- **U5.** After signing in, the app opens the address that was asked for, or the Dashboard if there wasn't one. The session survives a refresh and a restart in this browser.
- **U6.** Sign out is in the user menu (N7). It ends the session in this browser and returns to the sign-in screen. If the session expires or the backend refuses the token, the app returns to the sign-in screen and doesn't show stale data.
- **U7.** A person is shown by the display name in their Supabase user metadata, or their email if there's no name. The backend takes the person from the verified token on every request, never from the request.
- **U8.** The user menu button shows your initials, the first letters of your display name or email, up to two letters. Its label for screen readers uses your name.

## Who added and changed records

- **U9.** Every organization, contact, deal and activity records who added it and who last changed it. The backend sets both from the verified token: adding sets both to the signed-in person, and every later save sets last changed by to that person and leaves who added it alone.
- **U10.** Every record and activity shows who added it: the three tables have an Added by column (T11), record pages show Added by and Last changed by (R6), and activity entries on timelines, follow-ups and recent activity show who added them (A7, H6, H7).
- **U11.** Sample records and activities show "Sample data". Records made before this change show "Unknown".

### Sign-in screen

The sign-in screen replaces the top bar and the rest of the app, on the page background. A panel in the panel color sits in the middle of the page, holding the Accountable wordmark, the Email and Password fields and a Sea Green Sign in button with Midnight text. Labels are above the fields, and errors sit beside the form in Raspberry text. There are no sign-up, Google or password reset links. The saved theme applies, starting with System if none has been chosen.
