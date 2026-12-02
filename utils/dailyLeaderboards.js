const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, MessageFlags, TextDisplayBuilder } = require('discord.js');
const db = require('./database');

const MSG_CHANNEL_ID = process.env.LEADERBOARD_MESSAGES_CHANNEL_ID;
const PLACEHOLDER = 'REPLACE_ME';
const configuredVoiceChannel = process.env.LEADERBOARD_VOICE_CHANNEL_ID;
const VOICE_CHANNEL_ID = configuredVoiceChannel && configuredVoiceChannel !== PLACEHOLDER
    ? configuredVoiceChannel
    : MSG_CHANNEL_ID;

// ─── Formatting helpers ──────────────────────────────────────
function formatDate(dayStr) {
    const [y, m, d] = dayStr.split('-').map(Number);
    return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Warsaw',
        day: 'numeric', month: 'long', year: 'numeric',
    }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

function formatVoice(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
}

// ─── Queries ─────────────────────────────────────────────────
function topMessages(guildId, day) {
    return db.prepare(`
      SELECT user_id, count FROM daily_messages
      WHERE guild_id = ? AND day = ?
      ORDER BY count DESC LIMIT 10
    `).all(guildId, day);
}

function topVoice(guildId, day) {
    return db.prepare(`
      SELECT user_id, seconds FROM daily_voice
      WHERE guild_id = ? AND day = ? AND seconds > 0
      ORDER BY seconds DESC LIMIT 10
    `).all(guildId, day);
}

const boards = {
    messages: { title: '📨 Daily Messages', color: 0x5865F2, channel: MSG_CHANNEL_ID, query: topMessages },
    voice: { title: '🎙️ Daily Voice Activity', color: 0x57F287, channel: VOICE_CHANNEL_ID, query: topVoice },
};

function reportText(kind, day, rows) {
    const lines = rows.map((row, i) => {
        const score = kind === 'voice' ? formatVoice(row.seconds)
            : `${row.count} message${row.count === 1 ? '' : 's'}`;
        return `**${i + 1}.** <@${row.user_id}> — **${score}**`;
    });
    const empty = kind === 'voice' ? 'No eligible voice activity.' : 'No messages were sent.';
    return `## ${boards[kind].title} — ${formatDate(day)}\n${lines.join('\n') || empty}`;
}

async function postDailyLeaderboards(guild, day) {
    for (const [kind, board] of Object.entries(boards)) {
        const channel = guild.channels.cache.get(board.channel);
        if (!channel) continue;
        const key = `daily-board:${guild.id}:${kind}`;
        const previous = db.prepare('SELECT value FROM kv WHERE key = ?').get(key);
        if (previous && JSON.parse(previous.value).day >= day) continue;
        const content = reportText(kind, day, board.query(guild.id, day));
        const button = new ButtonBuilder().setCustomId(`daily-board:${kind}:${day}`)
            .setStyle(ButtonStyle.Secondary).setLabel('View leaderboard');
        try {
            await channel.send({
                content: `**${board.title} — ${formatDate(day)}**`,
                components: [new ActionRowBuilder().addComponents(button)],
            });
        } catch (error) {
            console.error(`[daily] post failed in ${board.channel}:`, error);
            continue;
        }
        db.transaction(() => {
            db.prepare('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)').run(key, JSON.stringify({ day, content }));
            // kind comes from the fixed boards map above.
            db.prepare(`DELETE FROM daily_${kind} WHERE guild_id = ? AND day <= ?`).run(guild.id, day);
        })();
    }
}

async function showDailyBoard(interaction) {
    const [, kind, day] = interaction.customId.split(':');
    const key = `daily-board:${interaction.guildId}:${kind}`;
    const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key);
    const report = row && JSON.parse(row.value);
    if (!report || report.day !== day) {
        return interaction.reply({ content: 'Use the latest daily leaderboard button.', flags: MessageFlags.Ephemeral });
    }
    const container = new ContainerBuilder().setAccentColor(boards[kind].color)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(report.content));
    return interaction.reply({
        components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
        allowedMentions: { parse: [] },
    });
}

module.exports = {
    postDailyLeaderboards,
    showDailyBoard,
    formatDate,
    formatVoice,
    topMessages,
    topVoice,
    MSG_CHANNEL_ID,
    VOICE_CHANNEL_ID,
};
