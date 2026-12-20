# ADR-0018: A sun report far below the model clears the obstacle it contradicts

- Status: accepted (2026-12-20)
- Date: 2026-12-20
- Amends: [ADR-0012](0012-sun-reports.md) (decision 3, "A report corrects the horizon, not a time slot"), alongside [ADR-0015](0015-sun-reports-span-deciduous-crowns.md)

## Context

A sun report caps the horizon over the bins within 5° of the sun's azimuth, at the altitude seen less 2° (ADR-0012). The sun leaves that patch of sky within about 20 to 40 minutes: it moves west about 12° an hour and, in the afternoon, sinks below the cap. So a report shows sun only around the moment it was made, even when the model's obstacle is not there at all.

Gambrinus Badajoz raised it on 20 December: the owner saw sun at 15:47, where the model has an 85° wall all round the terrace (a pin against the façade). The report gave 23 minutes of sun, until 16:10, while the terrace was in sun until much later. ADR-0015 already spreads a report across a deciduous crown, down to the leaf-off horizon; buildings, awnings and evergreens had no such rule.

## Decision

A sun cap that is far below the model also clears the rest of the obstacle it contradicts, whatever the obstacle is:

1. **Contradicted:** a bin of the cap where the model is at least `OBSTACLE_MIN_GAP = 10°` above the cap. A smaller gap means the model has the obstacle and only its edge or height is a little off, as when the sun just clears a roof: the cap stays in its slice, as before.
2. **The span** runs both ways from each contradicted bin through the same obstacle: bins where the model is still above the cap, with no step of more than `OBSTACLE_MAX_STEP = 3°` between neighbours (a bigger step starts another obstacle), at most `OBSTACLE_MAX_REACH = 45` bins away (about 3 to 4 hours of the sun's path). Where the model drops to the cap or below, the sky is already open in the model and the span ends.
3. In each span bin the horizon becomes 0: the obstacle counts as not there. The report says nothing about what is behind it, so the sun then counts until it leaves the span.
4. The extension inherits the cap's season and `confirmed`: from visitors it is approximate ("~"); from the owner or an accepted report, confirmed.
5. **Unchanged:** deciduous crowns in leaf (ADR-0015 lowers them to the leaf-off horizon, a better estimate; spans neither cover nor cross them), shade floors (ADR-0014; spans neither cover nor cross a floor's bins), and caps close to the model.

It is applied in the app, with the caps (`obstacleSpans` in `web/src/sun/corrections.ts`). The API, the build and `terraces.json` stay as they are.

## Alternatives considered

- **Wider fixed slices** (for example 15° and a larger margin). Simple, but blunt for every report: it adds sun past a real edge as easily as past a phantom obstacle, and still stops when the sun sinks below the cap.
- **Lowering the span to the cap's altitude.** Supported by the report, but the afternoon sun sinks below it within minutes, which is the problem this ADR solves.
- **Lowering the whole obstacle by the error at the report.** Keeps its shape, so a flat phantom wall still blocks the sinking sun soon after.
- **Asking for more reports later in the day.** Works without code, but each one covers another 40 minutes at most, and few people report twice.

## Consequences

- One report against a phantom obstacle (a wrong pin, a demolished building, an awning that is gone) can add hours of sun, not minutes. The 3-network consensus, the "~" and the owner's review still gate visitor reports.
- Where the pin itself is wrong, the span is a guess about the real sky. Moving the pin (docs/admin.md, "Fixing a terrace") remains the fix: the new horizon makes the report unnecessary.
- A real obstacle that the model makes far too tall is cleared along its whole width, though it may still block the low sun. Accepted for its "~", and the owner can reject a report that spreads too far.
