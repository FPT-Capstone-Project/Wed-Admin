# Synchronization follow-up audit

The full frontend suite reproduced 23 failures. None expected A/B labels, allocated-spawn placeholders, or calendar-based progress.

| Group | Failures | Root cause | Resolution |
| --- | ---: | --- | --- |
| Farm climate / climate tone | 18 | The summary helper averaged values but always returned muted status, blank labels, and no coverage details. This affects Overview environment KPIs. | Evaluate each floor against its real thresholds using the existing mushroom-specific climate tone rules. Preserve missing-data coverage and average all finite values. |
| Navigation / routes | 2 | Tests still required the removed standalone sessions menu and route. Sessions are consolidated under cultivation. | Update expectations without changing access permissions. |
| Environment snapshot | 2 | Tests expected six-hour expiry while the cache retains snapshots for 24 hours. | Verify six-hour restoration and 24-hour expiry. |
| QR | 1 | Test mocked the old direct HTTP implementation instead of the tray API and omitted App/React Query dependencies. | Update mocks and business error messages while retaining abort and object URL cleanup assertions. |

After fixes: 339 frontend tests passed; TypeScript, ESLint, and production build passed. Reports/Analytics tests passed without source changes.

Backend allocation mapping accepts numeric counts/strings, legacy booleans, and null. True resolves through known allocation or tray count (two bags per tray), false stays zero, and unknown data stays null. No database migration is required: spawn_issued is a computed API field, not a persisted boolean column. Farm OP inspection payload parsing does not require or validate this response-only field. Existing mobile consumers use the flag for truthiness; the response remains a standardized numeric count.
