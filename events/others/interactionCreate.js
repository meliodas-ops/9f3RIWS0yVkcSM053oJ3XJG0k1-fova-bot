const { Events, MessageFlags } = require('discord.js');

const { showDailyBoard } = require('../../utils/dailyLeaderboards');

module.exports = {
    name: Events.InteractionCreate,
    async execute(interaction) {
        if (interaction.isButton() && interaction.customId.startsWith('daily-board:')) {
            return showDailyBoard(interaction);
        }
        if (interaction.isButton() && interaction.customId.startsWith('rank:')) {
            return interaction.reply({ content: 'Use /rank to see the current card.', flags: MessageFlags.Ephemeral });
        }
        if (!interaction.isChatInputCommand()) return;

        const command = interaction.client.commands.get(interaction.commandName);

        if (!command) {
            console.error(`No command matching ${interaction.commandName} was found.`);
            return;
        }

        try {
            await command.execute(interaction);
        } catch (error) {
            console.error(`Error executing ${interaction.commandName}`);
            console.error(error);
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp({ content: 'There was an error while executing this command!', ephemeral: true });
            } else {
                await interaction.reply({ content: 'There was an error while executing this command!', ephemeral: true });
            }
        }
    },
};