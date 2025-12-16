import { Hono } from "@hono/hono";
import * as DiscordBot from "DenoDiscord/discord/client.ts";
import * as DiscordEvent from "DenoDiscord/discord/events.ts";
import { SlashCommandBuilder } from "discord.js";
import { decodeBotToken } from "DenoDiscord/api/tokenCodec.ts";

const app = new Hono();

const BOT_TOKEN_CTX_KEY = "botToken";
const BOT_TOKEN_SECRET = Deno.env.get("BOT_TOKEN_KEY") ?? "";

app.use("/bot/*", authorizeBotToken);
app.use("/guilds/*", authorizeBotToken);

app.get("/health", (c) => {
    return c.json({ ok: true });
});

app.post("/bot/channels/:channelId/send-message", async (c) => {
    const channelId = c.req.param("channelId");
    const { content } = await c.req.json();
    if (!channelId || !content) {
        return c.json({ error: "channelId and content are required" }, 400);
    }
    try {
        const channel = await DiscordBot.getChannelById(channelId);
        await DiscordBot.sendMessageToChannel(content, channel);
        return c.json({ ok: true });
    } catch (error) {
        return c.json({ error: error.message }, 500);
    }
});

app.post("/bot/users/:userId/send-message", async (c) => {
    const userId = c.req.param("userId");
    const { content } = await c.req.json();
    console.log("userId:", userId, "content:", content);
    if (!userId || !content) {
        return c.json({ error: "userId and content are required" }, 400);
    }
    try {
        await DiscordBot.sendMessageToUser(content, userId);
        return c.json({ ok: true });
    } catch (error) {
        return c.json({ error: error.message }, 500);
    }
});

app.get("/guilds", async (c) => {
    const guilds = await DiscordBot.getAllGuilds();
    const guildList = Array.from(guilds.values());
    return c.json({ guilds: guildList });
});

app.get("/guilds/:guildId/channels", async (c) => {
    const guildId = c.req.param("guildId");
    try {
        const channels = await DiscordBot.getAllChannelsInGuild(guildId);
        const channelList = Array.from(channels.values());
        return c.json({ channels: channelList });
    } catch (error) {
        return c.json({ error: error.message }, 500);
    }
});

app.get("/guilds/:guildId/users", async (c) => {
    const guildId = c.req.param("guildId");
    try {
        const users = await DiscordBot.getAllUsersInGuild(guildId);
        const userList = Array.from(users.values());
        return c.json({ users: userList });
    } catch (error) {
        return c.json({ error: error.message }, 500);
    }
});

app.get("/bot/invite-link", async (c) => {
    const inviteLink = await DiscordBot.getBotInviteLink();
    return c.json({ inviteLink });
});

app.post("/bot/trigger/on-join", async (c) => {
    const { guildId, message, channelId } = await c.req.json();
    if (!guildId || !message || !channelId) {
        return c.json({ error: "guildId, message, and channelId are required" }, 400);
    }
    DiscordEvent.onMemberJoin(async (member) => {
        const channel = await DiscordBot.getChannelById(channelId);
        await DiscordBot.sendMessageToChannel(message.replace("{user}", member.user.tag), channel);
    }, guildId);
    return c.json({ ok: true });
});

app.post("/bot/trigger/on-leave", async (c) => {
    const { guildId, message, channelId } = await c.req.json();
    if (!guildId || !message || !channelId) {
        return c.json({ error: "guildId, message, and channelId are required" }, 400);
    }
    DiscordEvent.onMemberLeave(async (member) => {
        const channel = await DiscordBot.getChannelById(channelId);
        await DiscordBot.sendMessageToChannel(message.replace("{user}", member.user.tag), channel);
    }, guildId);
    return c.json({ ok: true });
});

app.post("/bot/command/register", async (c) => {
    const { command, guildId, description, triggedMessage, channelId } =
        await c.req.json();
    if (!command || !description || !triggedMessage || !channelId) {
        return c.json(
            { error: "command, description, triggedMessage, and channelId are required" },
            400
        );
    }

    DiscordBot.registerChatCommand({
        definition: new SlashCommandBuilder()
            .setName(command)
            .setDescription(description)
            .toJSON(),
        execute: async (interaction) => {
            await interaction.reply("command executed!");
            const channel = await DiscordBot.getChannelById(channelId);
            await DiscordBot.sendMessageToChannel(
                triggedMessage.replace("{user}", interaction.user.tag),
                channel
            );
        },
    });

    await DiscordBot.registerGuildSlashCommands(guildId);
    return c.json({ ok: true });
});

app.notFound((c) => {
    return c.text("Not found", 404);
});

export default app;

async function authorizeBotToken(c: any, next: () => Promise<void>) {
    if (!BOT_TOKEN_SECRET) {
        return c.json({ error: "Server misconfigured: BOT_TOKEN_KEY missing" }, 500);
    }

    const header = c.req.header("authorization");
    if (!header || !header.startsWith("Bot ")) {
        return c.json(
            { error: "Authorization header required: 'authorization: Bot <ENCODED_TOKEN>'" },
            401
        );
    }

    const encoded = header.slice(4).trim();
    if (!encoded) {
        return c.json({ error: "Bot token is empty" }, 401);
    }

    try {
        const token = await decodeBotToken(encoded, BOT_TOKEN_SECRET);
        await DiscordBot.connectDiscordBot(token);
        c.set(BOT_TOKEN_CTX_KEY, token);
        await next();
    } catch (error) {
        return c.json({ error: error.message ?? "Failed to authorize bot token" }, 401);
    }
}
