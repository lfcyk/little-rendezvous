# little rendezvous

*Two strangers. One little adventure.*

A small online multiplayer browser game. Two people who have never met are put
in a tiny floating world. They can't talk, type or emote. They can only move and
touch things. Together they solve a little puzzle, and afterwards they may
become friends.

## Run it

```bash
npm install
npm run dev          # game server on :8787 + Vite client on :5173
```

Open <http://localhost:5173> in **two separate browser sessions**: a normal
window and a private window, or two different browsers. Each browser gets its
own anonymous guest identity. For quick local testing you can also give a tab
its own identity with `?profile=2`.

```bash
npm test             # solver proofs for every layout + two-client network tests
npm run typecheck
npm run build && npm start   # production: one Node process serves the client and /ws
```

## How a rendezvous goes

1. **Find someone.** You join a real-time queue. The server pairs the
   longest-waiting strangers and avoids re-pairing people who just met while
   anyone else is waiting.
2. **The gates.** Each stranger arrives in their own wide valley of dunes,
   in front of a stone gate and a pressure plate. Stepping on yours makes
   *both* gates tremble, but they only sink into the sand when both plates are
   pressed at the same time.
3. **The light.** In the ruined courtyard between the valleys, a lantern's
   beam must reach the
   sleeping crystal. What stands in the way changes from layout to layout:
   - **mirrors** you turn and **gates** you sink, but only the ones in *your*
     colour (peach or periwinkle);
   - **levers** that stay where you flip them and drive a gold gate somewhere
     else;
   - **buttons** far apart that must be pressed *together*, within about a
     second and a half (a shrinking ring shows the window);
   - **floor buttons** held down by anyone standing on them, or by a rock;
   - **rocks** anyone can push one cell, away from where they stand. They block
     light and weigh down floor buttons;
   - **shards**, little crystals that wake when the light ends on them and
     then stay awake, holding open the gate they are wired to. Often the light
     has to take a detour to a shard before it can find its way home.

   Faint golden wires on the ground show which switch drives which gate, and
   they pulse when touched. There are twelve layouts in three difficulties:
   gentle (`dawn`, `dusk`, `bloom`, `ember`), a little tricky (`hearth`,
   `chime`, `drift`, `lattice`, `glimmer`) and hard (`quarry`, `tide`,
   `lumen`). A pair's first round is gentle, the next tricky, then hard, and no
   layout repeats until they have played them all. A breadth-first solver in `shared/` proves
   each one is solvable together and impossible for either player alone.
4. **The awakening.** Two touch-stones rise beside the crystal. Standing on
   them together for a moment wakes it.
5. **The celebration.** Light pours into the sky. Then *You did it! Not bad for
   two strangers.* You can **become friends** (only if both choose it, and the
   other person never sees a one-sided offer), go on **one more adventure**
   (a new layout), or **say goodbye**.

Friends can see each other online and invite each other into a new rendezvous
from the friends panel on the home page.

## Architecture

```
shared/   world geometry, puzzle rules (pure), protocol types. Used by both sides.
server/   Node + ws. Matchmaker, authoritative sessions, friends, persistence.
client/   React + Vite + Tailwind v4 + React Three Fiber. Landing, matchmaking, 3D world.
supabase/ SQL migration for production persistence.
```

- **Authoritative server.** Clients send intentions (`move`, `interact`,
  `choice`). The server validates speed and walkable area, piece ownership,
  interaction range, stage, duplicate or replayed actions (per-player sequence
  numbers) and per-piece cooldowns. It then broadcasts the resulting state.
  Clients predict their own movement with the same shared walkability code and
  are corrected if they disagree.
- **Resilience.** The client reconnects with backoff and resumes its session
  using its guest token. The partner sees the other figure fade while they're
  away. Sessions end after 30 s without reconnecting, or after 15 minutes idle.
  Queue entries are removed as soon as a socket closes, and heartbeats drop dead
  connections. Opening the game in a second tab takes over from the first.
- **No chat by design.** The protocol has no message type that carries text
  between players.
- **Sound** is synthesised with Web Audio (pad, wind, pentatonic chimes), so
  there are no assets to load.

## Configuration

Nothing is required for local play. Guests and friendships are stored in
`server/data/db.json`.

For production persistence with **Supabase**:

1. Create a Supabase project.
2. Run `supabase/migrations/001_init.sql` in the SQL editor. It creates
   `guests`, `friendships` and `encounters`, with RLS enabled and no public
   policies.
3. Put these values in `server/.env` (see `.env.example`):
   - `SUPABASE_URL`: Project Settings → API → Project URL
   - `SUPABASE_SERVICE_ROLE_KEY`: Project Settings → API → `service_role` key.
     This key stays on the server only.
4. Restart the server. `GET /health` reports `"store": "supabase"`.

Guest identities are random tokens kept in the browser's localStorage. Only a
SHA-256 hash is stored. Permanent accounts (for example Supabase Auth) can be
added later by linking an auth user to a guest row.

### Deploying

The game server is a single stateful Node process: matchmaking and live
sessions live in memory. Deploy it somewhere that supports WebSockets (Fly.io,
Render, Railway, a VPS). Run `npm run build && npm start`. That serves the
client and `/ws` on `PORT`. To scale beyond one process you would need sticky
sessions plus a shared queue (for example Redis). That isn't needed for a first
version.

## Ideas for later

More puzzle environments, a daily rendezvous, a history of past encounters
(already recorded in `encounters`), optional cosmetics, and harder cooperative
puzzles.
