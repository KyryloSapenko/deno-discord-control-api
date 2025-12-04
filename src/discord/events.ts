import { Events, type Client, type GuildMember } from "discord.js";

const memberJoinHandlers = new Set<MemberHandler>();
const memberLeaveHandlers = new Set<MemberHandler>();
let eventsRegistered = false;

export type MemberHandler = {
    callback: (member: GuildMember) => void;
    guildId?: string;
};

export function registerEventListeners(client: Client): void {
    if (eventsRegistered) return;
    eventsRegistered = true;

    client.on(Events.GuildMemberAdd, (member) => {
        for (const record of memberJoinHandlers) {
            if (!record.guildId || record.guildId === member.guild.id) {
                record.callback(member);
            }
        }
    });

    client.on(Events.GuildMemberRemove, (member) => {
        for (const record of memberLeaveHandlers) {
            if (!record.guildId || record.guildId === member.guild.id) {
                record.callback(member);
            }
        }
    });
}

export function onMemberJoin(
    callback: (member: GuildMember) => void,
    guildId?: string
): () => void {
    const handler: MemberHandler = { callback, guildId };
    memberJoinHandlers.add(handler);
    return () => memberJoinHandlers.delete(handler);
}

export function onMemberLeave(
    callback: (member: GuildMember) => void,
    guildId?: string
): () => void {
    const handler: MemberHandler = { callback, guildId };
    memberLeaveHandlers.add(handler);
    return () => memberLeaveHandlers.delete(handler);
}
