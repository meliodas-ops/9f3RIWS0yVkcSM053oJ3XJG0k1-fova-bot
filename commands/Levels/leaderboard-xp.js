const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const sharp = require('sharp');
const db = require('../../utils/database');

const { levelFromXp, totalXpForLevel, xpForNextLevel } = require('../../utils/levelCurve');

const artworkUrl = 'https://ik.imagekit.io/hxvezoqrx/FoVe-1080x1920.png';
let artwork;

async function loadArtwork() {
    const response = await fetch(artworkUrl, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`Leaderboard artwork returned HTTP ${response.status}`);
    return sharp(Buffer.from(await response.arrayBuffer())).resize(1080, 1920).png().toBuffer();
}

function escapeXml(value) {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('leaderboard-xp')
        .setDescription('Top 10 members by total XP'),
    async execute(interaction) {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const rows = db.prepare(
            'SELECT user_id, level, xp FROM users WHERE guild_id = ? AND xp > 0 ORDER BY xp DESC, user_id ASC LIMIT 10'
        ).all(interaction.guildId);
        if (!rows.length) return interaction.editReply('No XP data yet.');

        try {
            artwork ??= loadArtwork().catch(error => { artwork = undefined; throw error; });
            const rowSpacing = (1920 - 64 + 12) / rows.length;
            const rowHeight = Math.min(176, Math.floor(rowSpacing) - 12);
            const entries = rows.map(async (row, i) => {
                const user = await interaction.client.users.fetch(row.user_id).catch(() => null);
                const name = user?.username ?? row.user_id;
                const top = Math.round(32 + i * rowSpacing + (rowSpacing - 12 - rowHeight) / 2);
                const color = ['#ffcf47', '#c6cad4', '#e49b62'][i] ?? '#ffffff';
                const level = levelFromXp(row.xp);
                const fill = Math.round(790 * (row.xp - totalXpForLevel(level)) / xpForNextLevel(level));
                let avatar;
                if (user) {
                    try {
                        const url = user.displayAvatarURL({ extension: 'png', size: 128 });
                        const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
                        if (response.ok) {
                            const input = await sharp(Buffer.from(await response.arrayBuffer())).resize(132, 132).png().toBuffer();
                            avatar = { input, left: 54, top: top + 22 };
                        }
                    } catch {
                        // Keep the initials tile when an avatar is unavailable.
                    }
                }
                const line = `<g transform="translate(0 ${top})" stroke="none">
                    <rect x="40" width="1000" height="${rowHeight}" rx="9" fill="#211c30" opacity=".89"/>
                    <rect x="54" y="22" width="132" height="132" rx="4" fill="#554568"/>
                    <text x="120" y="100" text-anchor="middle" font-size="30">${escapeXml(name.slice(0, 1).toUpperCase())}</text>
                    <text x="209" y="70" fill="${color}" font-size="33">#${i + 1}</text>
                    <text x="292" y="70" font-size="32" clip-path="url(#name)">@${escapeXml(name)}</text>
                    <text x="210" y="119" font-size="27">LVL: ${level}</text>
                    <text x="1000" y="119" text-anchor="end" font-size="23">${row.xp.toLocaleString('en-US')} XP</text>
                    <rect x="210" y="145" width="790" height="7" rx="3.5" fill="#928b9f"/>
                    <rect x="210" y="145" width="${fill}" height="7" rx="3.5" fill="#f0bbdf"/>
                </g>`;
                return { line, avatar };
            });
            const [background, lines] = await Promise.all([artwork, Promise.all(entries)]);
            const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920">
                <defs><clipPath id="name"><rect x="292" y="10" width="710" height="70"/></clipPath></defs>
                <g font-family="sans-serif" font-weight="bold" fill="white" stroke="#291b40" stroke-width="4" stroke-linejoin="round" paint-order="stroke fill">
                    ${lines.map(entry => entry.line).join('')}
                </g></svg>`);
            const attachment = await sharp(background).composite([{ input: overlay }, ...lines.map(entry => entry.avatar).filter(Boolean)]).png().toBuffer();
            return interaction.editReply({ files: [{ attachment, name: 'xp-leaderboard.png', description: 'Server rankings by total XP' }] });
        } catch (error) {
            console.error('XP leaderboard rendering failed:', error.message);
            return interaction.editReply('The leaderboard image could not load. Please try /leaderboard-xp again.');
        }
    },
};
