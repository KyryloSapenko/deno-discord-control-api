# Deno Discord Control API 🦕

Service-first toolkit for driving a Discord bot from HTTP calls. The project wraps a `discord.js` client with a lightweight Hono API so external systems can register tokens, broadcast messages, manage slash commands, and react to guild membership events without embedding Discord logic themselves.

## Key Capabilities
- **Explicit token lifecycle 🔐** — the bot never persists credentials; include `authorization: Bot <ENCODED_TOKEN>` on every request (including the first one after restart) so the client can authenticate before doing work.
- **Channel broadcasting 📢** — deliver arbitrary content to any text channel by ID once the bot is online.
- **Direct messaging 💌** — reach individual users by Discord ID to send private updates or alerts (guild mutual membership required by Discord).
- **Guild & channel discovery 🗺️** — list all guilds the bot joined and enumerate the channels per guild to drive UI pickers or automation rules.
- **Invite link generation 🔗** — fetch a ready-to-share OAuth invite with the precise permissions the bot requires.
- **Event hooks ⚙️** — subscribe to join/leave (and future) events so you can execute any custom workflow; the bundled example posts templated welcome/farewell messages, but nothing stops you from hitting external services instead.
- **Slash command orchestration 🧩** — register custom chat input commands, wire any asynchronous logic you need, and rely on the built-in error guard to keep user responses clean.

## Architecture Overview
- `src/api/server.ts` exposes REST routes using Hono. Each handler validates payloads, calls into the Discord client module, and returns structured JSON responses.
- `src/discord/client.ts` owns a singleton `discord.js` client, readiness guards, and helpers for channel lookup, invite creation, and guild caching.
- `src/discord/events.ts` centralises member lifecycle hooks, allowing multiple contextual callbacks while preventing duplicate listener registration.
- `src/discord/commands/registry.ts` tracks slash command definitions, wires them to incoming interactions, and syncs definitions either globally or per guild.

## Getting Started
1. **Requirements**
	- Deno v2 (or v1.39+) with npm compatibility.
	- A Discord application with a bot user and a bot token you can paste into API calls.
	- Network access to Discord’s gateway and the HTTP clients that will call your API.
2. **Install dependencies** — none beyond Deno; imports resolve via the `deno.json` map (Hono and discord.js are fetched automatically).
3. **Configure secrets** — set `BOT_TOKEN_KEY` in your environment (any length/characters); it is SHA-256–hashed to derive the AES key that encrypts/decrypts the bot token for the `authorization` header.
4. **Run the API** (loads `.env` automatically)
	```powershell
	deno task dev:api
	```
	The task launches `deno serve` on `http://localhost:7000` with the required permissions. Use `deno task dev:discord` separately if you want to watch only the bot client during development, but the API entry point already instantiates the client for you.

## Token Registration Is Mandatory
- **After every process start or restart**, the Discord client is disconnected and forgets credentials.
- **Every request** must include `authorization: Bot <ENCODED_TOKEN>`; the first authenticated call attaches to Discord, later calls reuse the live client.
- Health checks (`/health`) may stay unauthenticated; everything else expects the header.

## API Reference
All responses are JSON. Unless stated otherwise, success responses include `{ "ok": true }` and failures include an `error` message.

### `GET /health`
Returns `{ "ok": true }` so orchestrators can verify the server is alive.

### `POST /bot/token`
Header: `authorization: Bot <ENCODED_TOKEN>`

Legacy endpoint that now relies on the header-based token. Use it if you want an explicit “connect now” call; otherwise any authenticated route will connect the client as needed.

### `POST /bot/channels/:channelId/send-message`
Path param: `channelId`

Header: `authorization: Bot <ENCODED_TOKEN>`

Body: `{ "content": string }`

Fetches the referenced channel, verifies it is text-based, and relays the supplied content.

### `POST /bot/users/:userId/send-message`
Path param: `userId`

Header: `authorization: Bot <ENCODED_TOKEN>`

Body: `{ "content": string }`

Fetches the user (must share a guild or DM with the bot) and sends the message via DM.

### `GET /guilds`
Header: `authorization: Bot <ENCODED_TOKEN>`

Returns `{ "guilds": GuildSummary[] }`, where each summary is provided directly from the Discord.js cache (ID, name, etc.).

### `GET /guilds/:guildId/channels`
Header: `authorization: Bot <ENCODED_TOKEN>`

Returns `{ "channels": ChannelSummary[] }` for the specified guild after forcing a channel cache refresh. Useful for driving UI selection lists.

### `GET /guilds/:guildId/users`
Header: `authorization: Bot <ENCODED_TOKEN>`

Returns `{ "users": GuildMemberSummary[] }` after ensuring the guild’s member cache is populated. Ideal for pairing UI dropdowns with the user messaging endpoint.

### `GET /bot/invite-link`
Header: `authorization: Bot <ENCODED_TOKEN>`

Returns `{ "inviteLink": string }` with the bot’s OAuth URL using `SendMessages` and `ReadMessageHistory` permissions.

### `POST /bot/trigger/on-join`
Header: `authorization: Bot <ENCODED_TOKEN>`

Body: `{ "guildId": string, "message": string, "channelId": string }`

Registers a handler fired whenever a member joins the target guild. The message supports the placeholder `{user}` which is replaced with the member’s `user.tag` before sending to the provided channel.

### `POST /bot/trigger/on-leave`
Header: `authorization: Bot <ENCODED_TOKEN>`

Body: `{ "guildId": string, "message": string, "channelId": string }`

Identical contract to the on-join trigger but executes when members leave.

### `POST /bot/command/register`
Header: `authorization: Bot <ENCODED_TOKEN>`

Body: `{ "command": string, "guildId"?: string, "description": string, "triggedMessage": string, "channelId": string }`

1. Creates a slash command definition with the supplied name/description.
2. Registers an interaction handler that replies ephemerally with “command executed!” and also posts `triggedMessage` (with `{user}` replaced) to the target channel.
3. Calls `registerGuildSlashCommands(guildId)` to sync definitions for that guild (omit `guildId` to rely on global registration via `registerAllSlashCommands`).

## Encoding Helper
- Use `encodeBotToken(<plainToken>, Deno.env.get("BOT_TOKEN_KEY")!)` from `src/api/tokenCodec.ts` to produce the value for `authorization: Bot <ENCODED_TOKEN>`.
- The server automatically decodes and validates the encoded token per request using the same `BOT_TOKEN_KEY`.

### Automation Notes
- Multiple join/leave handlers can coexist; each registration returns a disposer if you need to remove it manually in future enhancements.
- Command execution is wrapped with try/catch so Discord users receive a friendly ephemeral error if something fails.
- All outbound Discord operations await the client readiness promise, ensuring race-free bootstrapping once the token is registered.

## Operational Tips
- Use `GET /health` before and after `/bot/token` to integrate with deployment scripts.
- Keep channel and guild IDs in a secure store; the API trusts callers and does not revalidate authorization beyond Discord’s own permissions.
- When iterating on slash commands, re-register them after code or description changes so Discord clients pick up the new schema.

With this API in place, any external workflow (CI jobs, CRMs, admin panels) can orchestrate Discord messaging and automations with predictable, restart-safe behavior.
