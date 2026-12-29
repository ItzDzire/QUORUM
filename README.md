# QUORUM

**[Open the live demo](https://quorum-campus.onrender.com/)** · No sign-in required. Try adding the 30th student, then simulate all confirmations.

The free Render instance can take about a minute to wake up. Shared rooms on this demo are temporary. Render clears local SQLite data when the service sleeps, restarts or redeploys. Use sample data only.

**Nobody has to go first.** A professor needs 30 students to run a workshop. Students want certificates. The society will issue them if a professor teaches. QUORUM checks whether everyone’s conditions could hold together, then collects a separate yes from each eligible participant.

## Run locally

Install [Node.js](https://nodejs.org/) 24.2 or newer with built-in SQLite. From the project directory run

```sh
node server.js
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). No package installation, credentials, cloud services or API keys are required. Stop with Ctrl+C. Rooms persist in rooms.sqlite. The interactive sample starts fresh each visit.

## Try it in two minutes

1. Open the workshop demo. Select **Instructor** to see the 30-student condition. With 29 students, losing the instructor also removes the society’s support and makes the students ineligible.
2. Click **Add the 30th student**. The cycle now works. Click **Simulate all confirmations** to see a confirmed plan.
3. Select **What if?** and remove the instructor. Watch the eligible counts collapse. **Exit simulation** restores the original agreement.
4. Create a **New initiative** called Study circle. Set Tutor and Student to one each. Pledge as a tutor who requires one student.
5. Copy the invite link into a private window on the same computer. Pledge as a student who requires one tutor. Wait up to three seconds for the first window to sync.
6. Confirm separately in both windows. Withdraw in one to reopen the plan and invalidate previous approvals.

## How it works

- [Browser](public/app.js) renders a role graph in SVG. A → B means at least one A pledge requires B. Select a role to read individual conditions. The simulator works on an isolated copy.
- [Engine](public/engine.js) starts with all pledges and repeatedly removes those whose minimum role counts fail. Removing people can only decrease counts, so no removed pledge could belong to any feasible subset. The remaining group is the largest mutually compatible set. The room also has a minimum for each role. Counts include the pledger.
- The engine uses transitive closure on the role graph to flag cycles. This is a visual hint. Individual conditions decide eligibility. For each role, the largest requested minimum minus current pledges, floored at zero, gives the extra unconditional volunteers needed to include **everyone**. A smaller subset may already be viable.
- [Server](server.js) uses Node HTTP and SQLite. One process serializes writes. Each roster change advances the plan version and clears confirmations. Stale submissions fail. Only eligible owners can confirm. A confirmed room accepts withdrawals and closes to new pledges until reopened.

## Verification

Run `node --test` for engine and HTTP integration tests, including a two-client confirmation and withdrawal. The HTTP test uses an in-memory database.

## Scope and privacy

This prototype supports 2–6 required roles, up to 500 pledges and AND conditions on headcounts. No payments, automated messages, verified identities, OR rules or deadlines. A confirmation records intent only.

Anyone with a room link can read its aliases and terms. Use fictional names. A random per-room browser key controls one pledge. Clearing site storage loses control of it. Another browser can create another pledge. Rooms have no automatic expiry. Keep the database private.

Localhost links only work on the host machine. PORT, QUORUM_HOST and DB configure the listener and database. For a shared deployment use HTTPS, persistent storage and a single server process. Add authentication, moderation, retention controls and rate limits before an open campus rollout.

## Credits

Built with assistance from OpenAI Codex for design, implementation, documentation and testing. Runtime components are [Node.js](https://nodejs.org/), [SQLite](https://sqlite.org/) via node:sqlite, standard browser APIs and original inline SVG. Uses the greatest fixed point method and Warshall’s transitive closure algorithm. No external art, fonts or paid APIs.
