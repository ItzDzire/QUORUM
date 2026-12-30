# QUORUM

**[Open QUORUM](https://quorum-students.onrender.com/)** · No sign-in required. Try the workshop simulation in your browser or select **New initiative** to create a shared room saved in a dedicated Supabase project.

Students want certificates. The society can issue them if an instructor teaches. The instructor needs 30 students. QUORUM finds out whether these promises can work together, then checks whether enough people actually said yes.

## Try the demo

1. Select **Instructor** to inspect the 30-student requirement. With only 29 students, the instructor drops out, followed by the certificate team and students.
2. Click **Add the 30th student**, then **Try one silent extra student**. The simulation adds a 31st student who never replies. The other 30 students and three providers form a valid group, so the plan goes ahead with 33 of 34 pledges.
3. Click **What if?** and remove the instructor. See how the dependencies fail. **Exit simulation** restores the original plan. **Reset** starts over.

## Try a live room with two participants

1. Choose **New initiative** and name it Study circle. Set Tutor and Student to one person each. Select **Create room**.
2. Select **Make a commitment**. Choose Tutor, require one Student, and pledge under a test alias.
3. Select **Copy invite link** and open the link in a different browser profile or on a second device. Join as a Student who needs one Tutor.
4. Confirm in both browsers. The room should show **Plan confirmed** within a few seconds. Reload to see the saved pledges. Withdraw one to see the room reopen.

Anyone with the invite can see the room. Use sample data and avoid sensitive details. Keep using the original browser profile to manage your pledge.

## Test shared rooms locally

Install [Node.js](https://nodejs.org/) 24.2 or newer. No package installation or API credentials are needed.

```sh
git clone https://github.com/ItzDzire/QUORUM.git
cd QUORUM
node --test
node server.js
```

Open [localhost](http://127.0.0.1:3000). Create a study circle requiring one tutor and one student. Pledge as a tutor who needs one student. Copy the invite into a private window on the same computer and pledge as a student who needs one tutor. The room refreshes every three seconds. Confirm in both windows. A withdrawal can reopen the plan. The browser that created the room can remove unwanted pledges.

Stop the server with Ctrl+C. Restart from the same directory to reuse quorum-local.sqlite. Localhost links work only on that computer. The file is local to your machine and separate from the retired design’s rooms.sqlite.

## Three design decisions

**Why keep removing pledges?** Each condition is a minimum headcount. If someone’s needs fail even with everyone present, no smaller group could meet them. Removing that person therefore preserves every workable subgroup. Repeat the same argument after each removal. When nothing changes, everyone remaining satisfies their conditions. This is the largest possible group. If even it misses a room minimum, no smaller group can meet it. This proof relies on minimums and does not cover maximums or exclusions.

**What if someone stays silent?** The [solver](supabase/functions/quorum-rooms/engine.js) runs the elimination process twice. The first pass finds eligible volunteers. The second starts from eligible people who said yes and repeats the checks using only those people. Silence never counts as consent. An extra silent pledge cannot veto the plan, but a missing required instructor still matters. A yes that depends on a missing reply is shown as awaiting others. The graph aggregates dependencies by role and highlights cycles using transitive closure. The individual conditions determine the result.

**Why did every roster change clear confirmations?** The original prototype treated each roster as a new agreement to avoid reusing stale consent. That allowed unrelated joins to erase progress. In this version a yes applies to the volunteer’s own minimums. Adding someone preserves prior approvals. Removing someone revokes approvals for people whose terms become impossible, then the solver checks the confirmed group again. New people cannot join an active plan. Participants can still withdraw.

## Reliability and limits

- [Request queue](public/sync.js) serializes writes behind polling. It skips redundant reads and retains the version reviewed by the user. A genuine roster conflict still requires another review.
- The [shared handler](supabase/functions/quorum-rooms/handler.js) validates pledges and checks ownership. A database revision protects simultaneous updates, including confirmations. A separate roster version guards stale user decisions.
- Rooms allow 2–6 required roles, up to 500 pledges and AND conditions on minimum counts. A pledge includes its owner in the count. No deadlines or automatic replacements.
- Anyone with the invite can read aliases and terms. Use fictional data. Browser keys establish control of a pledge without verifying identity. Clearing site storage loses control of that device’s pledges and organizer privileges. Removal does not ban rejoining. Public use needs identity checks, rate limits and a retention policy.

## Deployment

Render publishes the **static-supabase** branch using Node 24, build command `node --test && node build.js` and publish directory `dist`. Without SUPABASE_URL the static build is demo-only. The previous Render web service is suspended. Shared rooms use the quorum-rooms Edge Function and Postgres, so they survive frontend redeploys.

To enable cloud rooms in a separate project, apply [the SQL migration](supabase/migrations/202612290001_quorum_rooms.sql), then deploy the Edge Function using the [Supabase CLI](https://supabase.com/docs/guides/functions/deploy).

```sh
supabase functions deploy quorum-rooms --project-ref YOUR_PROJECT_REF
```

Set SUPABASE_URL to the project’s public HTTPS URL and rebuild. Keep service credentials in the Edge runtime. The table uses RLS with no direct browser grants. The function verifies device keys independently of Supabase Auth. Redeploy the function when changing the engine or server-side validation.

## Credits

Built with OpenAI Codex assistance for design, code, tests and documentation. Uses browser APIs and original inline SVG, Node.js with built-in SQLite for local testing, and a [Supabase](https://supabase.com/) Postgres and Edge Functions adapter. No third-party art, fonts or paid APIs are required.
