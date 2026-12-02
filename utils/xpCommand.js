const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { adjustXp } = require('./xp');
const { levelUpRoleLines } = require('./roles');

const descriptions = {
    grant: 'Add XP to a member',
    remove: 'Subtract XP from a member',
    set: 'Set a member’s total XP',
    reset: 'Reset a member to zero XP',
};

function xpCommand(operation) {
    const data = new SlashCommandBuilder()
        .setName(`${operation}-xp`)
        .setDescription(`[dev] ${descriptions[operation]}`)
        .addUserOption(o => o.setName('user').setDescription('Member').setRequired(true));

    const minimum = operation === 'set' ? 0 : 1;
    if (operation !== 'reset') {
        data.addIntegerOption(o => o.setName('amount').setDescription('XP amount')
            .setMinValue(minimum).setRequired(true));
    }

    async function execute(interaction) {
        if (!interaction.guildId || interaction.user.id !== process.env.OWNER_ID) {
            return interaction.reply({ content: '❌ Not authorized.', flags: MessageFlags.Ephemeral });
        }
        const target = interaction.options.getUser('user', true);
        const amount = operation === 'reset' ? 0 : interaction.options.getInteger('amount', true);
        if (operation !== 'reset' && (!Number.isSafeInteger(amount) || amount < minimum)) {
            return interaction.reply({ content: `Enter a whole number of at least ${minimum}.`, flags: MessageFlags.Ephemeral });
        }

        await interaction.deferReply();
        const result = adjustXp(interaction.guildId, target.id, operation, amount);
        const lines = [`${target.tag} now has **${result.totalXp.toLocaleString()} XP** (level **${result.level}**).`];
        if (result.leveledUp) {
            const member = await interaction.guild.members.fetch(target.id).catch(() => null);
            const roleLines = await levelUpRoleLines(member, result.oldLevel, result.level);
            if (roleLines) lines.push(roleLines);
        }
        await interaction.editReply({ content: lines.join('\n'), allowedMentions: { parse: [] } });
    }

    return { data, execute };
}

module.exports = { xpCommand };
