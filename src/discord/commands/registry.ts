import {
    Collection,
    Events,
    type ChatInputCommandInteraction,
    type Client,
    type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from "discord.js";

export type ChatInputCommand = {
    definition: RESTPostAPIChatInputApplicationCommandsJSONBody;
    execute: (interaction: ChatInputCommandInteraction) => Promise<void>;
};

export function createCommandRegistry({
    client,
    ensureReady,
}: {
    client: Client;
    ensureReady: () => Promise<void>;
}) {
    const commandMap = new Collection<string, ChatInputCommand>();

    client.on(Events.InteractionCreate, async (interaction) => {
        if (!interaction.isChatInputCommand()) return;
        const command = commandMap.get(interaction.commandName);
        if (!command) return;

        try {
            await command.execute(interaction);
        } catch (error) {
            console.error(`Failed to execute ${interaction.commandName}`, error);
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp({
                    content: "Error occurred while executing the command.",
                    ephemeral: true,
                });
            } else {
                await interaction.reply({
                    content: "Error occurred while executing the command.",
                    ephemeral: true,
                });
            }
        }
    });

    async function syncCommands(guildId?: string): Promise<void> {
        if (!client.application) {
            console.warn(
                "Cannot register slash commands: application context unavailable."
            );
            return;
        }

        await client.application.commands.set(
            commandMap.map((cmd) => cmd.definition),
            guildId
        );
        const scope = guildId ? `guild ${guildId}` : "global";
        console.log(`Registered ${commandMap.size} slash command(s) for ${scope}`);
    }

    return {
        registerChatCommand(command: ChatInputCommand) {
            commandMap.set(command.definition.name, command);
        },
        async registerAllSlashCommands(): Promise<void> {
            await ensureReady();
            await syncCommands();
        },
        async registerGuildSlashCommands(guildId: string): Promise<void> {
            await ensureReady();
            await syncCommands(guildId);
        },
    };
}
