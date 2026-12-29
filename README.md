# QUORUM

**[Try the live workshop demo](https://quorum-students.onrender.com/)** · No sign-in required. Add the 30th student and simulate confirmations.

**Nobody has to go first.** A professor needs 30 students to run a workshop. Students want certificates. The society will issue them if a professor teaches. QUORUM checks whether everyone’s conditions could hold together, then collects a separate yes from each eligible participant.

## Run locally

Install Node.js 24.2+ and Python 3. From the repository root, run

```sh
node build.js
python3 -m http.server 3000 --directory dist --bind 127.0.0.1
```

Open [localhost](http://127.0.0.1:3000). The workshop demo and simulations run entirely in the browser. To enable shared rooms, configure Supabase before building.

## Shared rooms and deployment

1. Create a Supabase project and apply [the migration](supabase/migrations/202612290001_quorum_rooms.sql) in its SQL editor. The table has RLS enabled and no client grants.
2. Using the [Supabase CLI](https://supabase.com/docs/guides/functions/deploy), run `supabase functions deploy quorum-rooms --project-ref YOUR_PROJECT_REF` from the repository root. The checked-in function configuration uses device keys for pledge ownership. The service credential stays in the Edge runtime.
3. Set the build environment variable `SUPABASE_URL` to the project's public HTTPS URL. Do not put secret keys in the build. Leave this variable unset for a demo-only build.
4. For a Render Static Site, use Node 24, the build command `node --test && node build.js` and the publish directory `dist`. Deploy the Edge Function separately after changing its code or the shared solver.

## Try it in two minutes

1. Open the workshop demo. Select **Instructor** to see the 30-student condition. With 29 students, losing the instructor also removes the society’s support and makes the students ineligible.
2. Click **Add the 30th student**. The cycle now works. Click **Simulate all confirmations** to see a confirmed plan.
3. Select **What if?** and remove the instructor. Watch the eligible counts collapse. **Exit simulation** restores the original agreement.
4. With Supabase configured, create a **New initiative** called Study circle. Set Tutor and Student to one each. Pledge as a tutor who requires one student.
5. Copy the invite link into a private window on the same computer. Pledge as a student who requires one tutor. Wait up to three seconds for the first window to sync.
6. Confirm separately in both windows. Withdraw in one to reopen the plan and invalidate previous approvals.

## How it works

- [Browser](public/app.js) renders a role graph in SVG. A → B means at least one A pledge requires B. Select a role to read individual conditions. The simulator works on an isolated copy.
- [Engine](supabase/functions/quorum-rooms/engine.js) starts with all pledges and repeatedly removes those whose minimum role counts fail. Removing people can only decrease counts, so no removed pledge could belong to any feasible subset. The remaining group is the largest mutually compatible set. The room also has a minimum for each role. Counts include the pledger.
- The engine uses transitive closure on the role graph to flag cycles. This is a visual hint. Individual conditions decide eligibility. For each role, the largest requested minimum minus current pledges, floored at zero, gives the extra unconditional volunteers needed to include **everyone**. A smaller subset may already be viable.
- [Supabase Edge Function](supabase/functions/quorum-rooms/handler.js) validates room changes. Conditional Postgres writes compare the stored revision and retry concurrent updates. Each roster change advances the plan version and clears confirmations. Stale submissions fail. Only eligible owners can confirm. A confirmed room accepts withdrawals and closes to new pledges until reopened.

## Verification

Run `node --test` for engine and HTTP integration tests, including a two-client confirmation and withdrawal. The HTTP handler tests use an in-memory storage adapter.

## Scope and privacy

This prototype supports 2–6 required roles, up to 500 pledges and AND conditions on headcounts. No payments, automated messages, verified identities, OR rules or deadlines. A confirmation records intent only.

Anyone with a room link can read its aliases and terms. Use fictional names. A random per-room browser key controls one pledge. Clearing site storage loses control of it. Another browser can create another pledge. Rooms have no automatic expiry. Keep the database private.

Add authentication, moderation, retention controls and rate limits before an open campus rollout.

## Credits

Built with assistance from OpenAI Codex for design, implementation, documentation and testing. Runtime components are [Node.js](https://nodejs.org/), [Supabase](https://supabase.com/) Postgres and Edge Functions, standard browser APIs and original inline SVG. Uses the greatest fixed point method and Warshall’s transitive closure algorithm. No external art, fonts or paid APIs.
