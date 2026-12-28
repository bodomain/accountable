# Dark mode plan

## Files that change

| File                     | Planned change                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `frontend/src/app.tsx`   | Add the theme button to the shared workspace header. Use one theme state across routes and name the button for the mode it will switch to. |
| `frontend/index.html`    | Apply the saved choice to the document root before the stylesheet and React load.                                                          |
| `frontend/src/main.tsx`  | Read the document theme and pass it to the workspace as its initial value.                                                                 |
| `frontend/src/style.css` | Define the shared light and dark color tokens and apply them to the shell, screens, controls and overlays.                                 |
| `frontend/src/views.tsx` | Apply the tokens to the dashboard charts, pipeline distribution rings, funnel and board indicators.                                        |
| `frontend/src/model.ts`  | Move the stage color values into the shared tokens while preserving the existing stage-to-color mapping.                                   |
| `e2e/crm.spec.ts`        | Add browser coverage for the default mode, the toggle across routes, and reload persistence in both directions.                            |
| `docs/STATUS.md`         | Record the implemented behavior and verification results once the checks pass.                                                             |

## Order of work

1. **Set up the theme and toggle.** **Done.** Capture the current light-mode appearance for comparison. Add the page background and text tokens, the document-level theme, browser storage and the keyboard-accessible toggle. Use the existing shared workspace header as the top bar and place the toggle after the page action. Fall back to light mode when the saved choice is missing, invalid or unavailable. Add the reload regression test.

   The 1280 × 800 light-mode baseline for the dashboard, pipeline and deal detail is saved locally in `.cache/dark-mode-baseline/`.

2. **Theme the screens and controls.** **Done.** Replace fixed UI colors with shared tokens while preserving their current light-mode values. Cover navigation, lists, detail pages, the pipeline board, forms, drawers, dialogs, validation, notices and focus states. Use the brand's dark page background, slightly lighter panels and Sea Mist text. Compare light mode with the baseline.
3. **Theme charts and board indicators.** **Done.** Connect the Recharts series, axes, gridlines and tooltips, the shared distribution rings and legends, the funnel and board indicators to the same tokens. Check live theme switching and confirm that chart values, formatting and keyboard interactions still work.
4. **Verify and record.** **Done.** Complete route coverage in Playwright, review the screens in both modes, run `npm run check` from the repository root and record the results in `docs/STATUS.md`.

## Risks

- The top bar placement assumes the existing workspace header. Check that the added control leaves room for long record titles and page actions and that overdue and today's work remain visible at 1280 × 800.
- Current styling reuses some light colors for different purposes. Give page, panel, text and accent foregrounds their own tokens where they need to differ. Check the original light values before replacing literals.
- Recharts uses its own defaults for axes, gridlines and tooltips. Verify the rendered text and surfaces in both modes, including focused or hovered data points.
- A saved dark choice can flash light on reload if it is restored after the first paint. Apply the saved mode during startup and inspect a reload in Chrome. The acceptance requirement covers reloads. Persistence after closing the browser remains unspecified.

## Proof

- **Playwright default and reload test.** In a fresh context with device dark mode emulated, verify the app starts in light mode. Switch to dark using the keyboard, reload, and verify that the page and toggle both reflect dark mode. Switch back to light and verify that light mode also survives reload.
- **Playwright route test.** Check that the toggle is available and the chosen mode carries across Dashboard, Organizations, Contacts, Deals, Pipeline and all three record detail routes. Toggle on a detail page and verify the mode on the next route.
- **Chrome visual checks.** Compare light mode with the baseline and inspect both modes at 1280 × 800. Check readable text and visible focus in tables, detail pages, drawers, dialogs, loading, empty and error states. Check chart labels, legends and tooltips on hover and focus, and verify that theme changes leave chart values intact.
- **Full check.** Run `npm run check` from the repository root to verify formatting, lint, types and the existing Vitest, pytest and Playwright suites, including the new browser tests.
