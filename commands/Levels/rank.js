const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const renderCard = require('../../utils/rankCard');
const db = require('../../utils/database');
const {
    progressFromXp, streakMultiplier, BOOSTER_MULTIPLIER, VANITY_MULTIPLIER, BOOSTER_ROLE_ID, VANITY_ROLE_ID,
} = require('../../utils/xp');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('rank')
        .setDescription('Show a member’s level and XP')
        .addUserOption(o => o.setName('target').setDescription('Whose rank to show')),
    async execute(interaction) {
        const target = interaction.options.getUser('target') ?? interaction.user;
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const row = db.prepare(
            'SELECT xp, streak FROM users WHERE user_id = ? AND guild_id = ?'
        ).get(target.id, interaction.guildId);

        const xp = row?.xp ?? 0;
        const streak = row?.streak ?? 0;
        const p = progressFromXp(xp);
        const member = await interaction.guild.members.fetch(target.id).catch(() => null);
        const roles = member?.roles?.cache;
        const isBooster = roles?.has(BOOSTER_ROLE_ID) ?? false;
        const hasVanity = roles?.has(VANITY_ROLE_ID) ?? false;

        const rank = xp > 0 ? db.prepare(
            'SELECT COUNT(*) + 1 AS position FROM users WHERE guild_id = ? AND xp > ?'
        ).get(interaction.guildId, xp).position : null;
        try {
            const boosts = [];
            if (isBooster) boosts.push(`Booster ×${BOOSTER_MULTIPLIER}`);
            if (hasVanity) boosts.push(`Vanity ×${VANITY_MULTIPLIER}`);
            if (streak > 0) boosts.push(`Streak ×${streakMultiplier(streak).toFixed(2)}`);
            const card = await renderCard(member, target, p, rank, boosts);
            return interaction.editReply({
                files: [{ attachment: card, name: 'rank.png', description: `${target.username}, level ${p.level}, ${xp} XP` }],
            });
        } catch (error) {
            console.error('Rank card rendering failed:', error.message);
            return interaction.editReply('The rank card could not load. Please try /rank again.');
        }
    },
};
