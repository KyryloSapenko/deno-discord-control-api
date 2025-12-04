import { Client, Events, GatewayIntentBits, type TextBasedChannel } from "discord.js";
import { registerEventListeners } from "DenoDiscord/discord/events.ts";
import { createCommandRegistry } from "DenoDiscord/discord/commands/registry.ts";

export const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildMembers,
    ],
});

let resolveReady: (() => void) | null = null;
let botReady = false;
const readyPromise = new Promise<void>((resolve) => {
    resolveReady = resolve;
});

client.once(Events.ClientReady, async (readyClient) => {
    try {
        await logBotInfo(readyClient);
    } catch (error) {
        console.error("Failed during ready handler logging", error);
    } finally {
        botReady = true;
        resolveReady?.();
    }
});

registerEventListeners(client);

let loginPromise: Promise<string> | null = null;
export async function connectDiscordBot(token: string): Promise<void> {
    if (botReady) return;
    if (!token) throw new Error("TOKEN is required to connect the Discord bot");
    if (!loginPromise) {
        loginPromise = client.login(token);
    }
    await loginPromise;
}

export async function sendMessageToChannel(content: string, channel: TextBasedChannel) {
    await readyPromise;
    await channel.send(content);
}

export async function sendMessageToUser(content: string, userId: string) {
    await readyPromise;
    const user = await client.users.fetch(userId);
    await user.send(content);
}

export async function getChannelById(channelId: string): Promise<TextBasedChannel> {
    await readyPromise;
    const channel = await client.channels.fetch(channelId);
    if (!channel || !channel.isTextBased()) {
        throw new Error(`Channel ${channelId} is not text-based or cannot be fetched.`);
    }
    return channel;
}

export async function getBotInviteLink() {
    await readyPromise;
    return client.generateInvite({
        scopes: ["bot"],
        permissions: ["SendMessages", "ReadMessageHistory"],
    });
}

export async function getAllGuilds() {
    await readyPromise;
    return client.guilds.cache;
}

export async function getAllChannelsInGuild(guildId: string) {
    await readyPromise;
    const guild = await client.guilds.fetch(guildId);
    if (!guild) {
        throw new Error(`Guild with ID ${guildId} not found.`);
    }
    await guild.channels.fetch();
    return guild.channels.cache;
}

export async function getAllUsersInGuild(guildId: string) {
    await readyPromise;
    const guild = await client.guilds.fetch(guildId);
    if (!guild) {
        throw new Error(`Guild with ID ${guildId} not found.`);
    }
    await guild.members.fetch();
    return guild.members.cache;
}

const commandRegistry = createCommandRegistry({
    client,
    ensureReady,
});

export const {
    registerChatCommand,
    registerAllSlashCommands,
    registerGuildSlashCommands,
} = commandRegistry;

async function ensureReady(): Promise<void> {
    if (botReady) return;
    await readyPromise;
}

async function logBotInfo(readyClient: typeof client) {
    console.log(`Logged in as ${readyClient.user.tag}!`);
    const invite = readyClient.generateInvite({
        scopes: ["bot"],
        permissions: ["SendMessages", "ReadMessageHistory"],
    });
    console.log(`Invite URL: ${invite}`);
    for (const guild of client.guilds.cache.values()) {
        console.log(`${guild.name} (${guild.id})`);
    }
}
