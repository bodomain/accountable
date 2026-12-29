## Security

Accountable is shared on the web, so sign-in and the Supabase database protect the data:

- Every `/api` route checks the Supabase access token on every request. A missing, expired, invalid or wrongly signed token gets 401 and no data. The backend checks the token's signature, issuer, audience and expiry against Supabase's signing keys, and takes the person from the verified token, never from a header, query or request body.
- The browser holds only `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, given to it by the config script. It never holds `DATABASE_URL` or any Supabase secret key; those stay in the backend's environment and Render's settings. `.env` is git-ignored, and gitleaks allows only `.env`, which git ignores.
- Sign-ups are turned off in the Supabase project, and there's no sign-up page. People are added only in Supabase's dashboard. Passwords are typed into Supabase Auth and never reach the backend.
- Every table the app creates has row-level security turned on in Supabase's `public` schema, with no policies. The publishable key is public, so without this Supabase's Data API would let anyone holding it read or write the tables. Only the backend's database connection, which owns the tables, reaches them.
- The backend and Vite listen on the local machine only when running locally. The deployed service answers on Render's HTTPS `onrender.com` address and any custom domains listed in `ACCOUNTABLE_ALLOWED_HOSTS`; the backend's trusted host check accepts only `localhost`, `127.0.0.1`, that `onrender.com` address and those custom domains.
- No cross-origin access is allowed, and Vite's CORS support is off, since by default it trusts pages on other local ports. Vite also serves only `frontend/` and the packages, since by default it serves the whole repo, `.env` included.
- The API accepts only JSON request bodies.
- Website links must be `http` or `https`, so a saved value can't run a script when clicked.
- The test-only auth mode, which accepts a fixed test token for a fixed test user and skips Supabase Auth in the frontend, is turned on only by the test scripts for their own servers. Production has no test auth setting, so the fixed token is refused.
