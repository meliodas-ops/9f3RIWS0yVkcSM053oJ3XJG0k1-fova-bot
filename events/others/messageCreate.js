const {
    Events,
    MessageFlags,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
} = require('discord.js');
const { recordMessage } = require('../../utils/streak');
const {
    grantXp,
    totalXpForLevel,
    BOOSTER_ROLE_ID,
    VANITY_ROLE_ID,
    isOnMessageCooldown,
    markMessageXpAward,
    randomBaseXp,
} = require('../../utils/xp');
const { levelUpRoleLines } = require('../../utils/roles');
const { buildPngContainer } = require('../../utils/pngEmbed');

const PNG_CHANNEL_ID = '1570565930377805954';
const XP_CHANNEL_IDS = [
    '1570565930377805954',
    '1570824107904204841',
];
const PNG_REGEX = /\bPNG\b/i;

module.exports = {
    name: Events.MessageCreate,
    async execute(message) {
        if (message.author.bot) return;
        if (!message.guild) return;

        // ── PNG trigger (always, regardless of cooldown) ────────
        if (message.channel.id === PNG_CHANNEL_ID && PNG_REGEX.test(message.content)) {
            try {
                await message.reply({
                    components: [buildPngContainer()],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { parse: [], repliedUser: false },
                });
            } catch (err) {
                console.error('[png trigger]', err);
            }
        }

        if (!XP_CHANNEL_IDS.includes(message.channel.id)) return;

        // ── Streak + daily count (always) ───────────────────────
        const { streak, reset } = recordMessage(message.guild.id, message.author.id);
        if (reset) {
            const container = new ContainerBuilder()
                .setAccentColor(0xED4245)
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `🔁 <@${message.author.id}> your streak reset, but a new one just started: **1 day**.`,
                    ),
                );

            message.channel.send({
                components: [container],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { users: [message.author.id] },
            }).catch(err => console.error('[messageCreate: streak reset]', err));
        }

        // ── XP (cooldown-gated) ─────────────────────────────────
        if (isOnMessageCooldown(message.guild.id, message.author.id)) return;

        const member = message.member;
        const roles = member?.roles?.cache;
        const isBooster = roles?.has(BOOSTER_ROLE_ID) ?? false;
        const hasVanity = roles?.has(VANITY_ROLE_ID) ?? false;

        const base = randomBaseXp();
        const result = grantXp(message.guild.id, message.author.id, base, {
            isBooster,
            hasVanity,
            streak,
        });

        // Only start the cooldown when XP was actually awarded
        if (result.xpGained > 0) {
            markMessageXpAward(message.guild.id, message.author.id);
        }

        if (result.leveledUp) {
            const rewardMember = member ?? await message.guild.members.fetch(message.author.id).catch(() => null);
            const roleLines = await levelUpRoleLines(rewardMember, result.oldLevel, result.newLevel);
            const remaining = totalXpForLevel(result.newLevel + 1) - result.totalXp;

            const container = new ContainerBuilder()
                .setAccentColor(0x57F287)
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `## 🎉 Level up!\n<@${message.author.id}> reached **level ${result.newLevel}** (+${result.xpGained} XP)`,
                    ),
                )
                .addSeparatorComponents(
                    new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
                )
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `**${remaining.toLocaleString()} XP** to level ${result.newLevel + 1}`,
                    ),
                );

            if (roleLines) {
                container.addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(roleLines),
                );
            }

            await message.channel.send({
                components: [container],
                flags: MessageFlags.IsComponentsV2,
                // only the member who leveled up gets pinged
                allowedMentions: { parse: [], users: [message.author.id] },
            }).catch(err => console.error('[messageCreate: level up]', err));
        }
    },
};