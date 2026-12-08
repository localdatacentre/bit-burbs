# Dosh Shop reset decision, 8 December 2026

**Recommendation for the beta — keep 6 pm Brisbane.** The named-city Dosh Shop and the economy currently turn over together at 08:00 UTC. A morning shop would suit players who want to plan purchases before work. It would also give Brisbane players two separate daily changeovers. This review has no time-of-day purchase data to establish which window reaches more players.

## What the game schedules

The named-city market button opens the Exchange shop. In `dosh-shop-schedule.js`, one shared game day produces four offers. Three days in each Monday-based shop week include a free offer. Mixed and single-item deals rotate, with alternating pools to avoid a repeated offer ID on consecutive days. The backend recomputes the day from its clock. It checks the submitted day and offer, records the city’s claims, debits Dosh and credits rewards together. A repeated claim for the same offer in that window does not pay twice. Old clients submitting a purchase after a rotation must refresh.

The active Exchange response contains daily offers and claims only. The older city market in `index.html` has a separate week helper anchored to Monday midnight in the device’s time zone and inventory for previously owned shop items. The active named-city shop has no weekly building purchase. Changing just the daily offset would shift the free-offer calendar without implementing or rescheduling a weekly exclusive. The economy day in `economy-core.js` uses 6 pm Brisbane. The adaptive task board separately uses 6 pm on the device’s local clock.

| Player impact | Keep 6 pm Brisbane | Move only the shop to 6 am Brisbane |
|---|---|---|
| Daily deals | Evening players see fresh offers. A morning player can buy from the same set until 6 pm. | Fresh offers before work or school. Evening players see that morning’s set until 6 am the following day. Each regular set still lasts 24 hours. |
| Clocks and reminders | The named-city shop, economy day and Brisbane task board agree. Current countdowns and shop notifications already use this boundary. | Shop changes at 20:00 UTC on the preceding calendar date. Economy counters still change at 08:00 UTC. Copy, countdowns, notifications and the purchase server must use the appropriate boundary. |
| Weekly content | Three free-offer days continue on the existing shop-week clock. A future weekly building could have a separately advertised Monday 6 pm Brisbane boundary. | Realign the Monday week calculation with the morning boundary. A future weekly building could change Monday 6 am Brisbane or keep its own advertised time. Previously owned inventory stays available. |
| Existing purchases | Current receipts stay valid until their displayed expiry. Players keep delivered rewards and placed or stored items. | A blind offset change can shorten a set to 12 hours, reopen a claimed deal or reject an in-flight purchase. Preserve the old window’s claims and delivered rewards through a deliberate transition. |

## If a morning reset is approved later

1. Announce the transition in Brisbane time. For example, extend the final Monday 6 pm set through **Wednesday 6 am** (36 hours). Keep the same offers and receipts for that extension, then start a fresh 24-hour set.
2. Give each offer window a stable ID and give the new schedule an explicit version and effective timestamp on client and server. Anchor the shop day to the Brisbane date on which it starts. Monday 6 am Brisbane is Sunday 20:00 UTC, so a UTC weekday alone would select the wrong Monday seed.
3. Respect the server’s recorded outcome. A committed claim keeps its rewards and debit. A stale request that never committed should refresh before the player chooses again. Keep wallets, building ownership and placed/stored items. If weekly sales are introduced, key their receipts by weekly window independently of daily claims.
4. Check the millisecond before and at each boundary, Sunday/Monday rollover, three free days per ordinary week, purchases on either side of cutover and concurrent attempts to claim the same deal. Check countdowns and notifications in Brisbane and another device time zone.

Sources in the project are `dosh-shop-schedule.js` (pool and clock), `banksia-exchange.html` (rendering and recovery), `index.html` (routing, weekly helper and inventory), `economy-core.js` (cycle and week), `daily-task-core.js` (task clock), and Studio’s `hosting/dosh-shop.js` (authoritative purchase and claim).
