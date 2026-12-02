const { Events, WebhookClient } = require('discord.js');
const sharp = require('sharp');

const SELFIE_CHANNEL_ID = '1570452807377485977';
const VANITY_TEXT = 'discord.gg/FoVe';

async function watermarkImage({ url, name }) {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`Image download failed (${response.status})`);

    const image = sharp(Buffer.from(await response.arrayBuffer()), { animated: true });
    const { autoOrient, pages = 1, pageHeight } = await image.metadata();
    const { width, height: orientedHeight } = autoOrient;
    const height = pages > 1 ? pageHeight : orientedHeight;
    const fontSize = Math.min(width * 0.095, height * 0.2);
    const overlay = Buffer.from(`
        <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
            <g opacity="0.5">
                <text x="50%" y="${height / 2 + fontSize * 0.3}" text-anchor="middle"
                    font-family="sans-serif" font-size="${fontSize}" font-weight="bold"
                    fill="#161616" stroke="#f5f5f5" stroke-width="${fontSize * 0.055}"
                    stroke-linejoin="round" paint-order="stroke fill">${VANITY_TEXT}</text>
            </g>
        </svg>
    `);

    const attachment = await image.autoOrient()
        .composite([{ input: overlay, tile: pages > 1, gravity: 'northwest' }])
        .webp().toBuffer();
    return { attachment, name: `${name.replace(/\.[^.]+$/, '')}.webp` };
}

module.exports = {
    name: Events.MessageCreate,
    async execute(message) {
        if (message.channelId !== SELFIE_CHANNEL_ID || message.system || message.author.bot || message.webhookId) return;

        const images = message.attachments.filter(attachment =>
            attachment.contentType?.startsWith('image/'),
        );

        try {
            if (images.size > 0) {
                if (!message.deletable) {
                    console.warn('[selfies] Cannot delete an original message in the selfie channel.');
                    return;
                }

                // Upload first so a failed repost leaves the original photo available.
                const files = [];
                for (const image of images.values()) {
                    files.push(await watermarkImage(image));
                }
                const webhook = new WebhookClient({ url: process.env.WEBHOOK_URL });
                const repost = await webhook.send({
                    username: message.member?.displayName ?? message.author.displayName,
                    avatarURL: (message.member ?? message.author).displayAvatarURL(),
                    files,
                });

                if (repost.channel_id !== SELFIE_CHANNEL_ID || repost.webhook_id !== webhook.id || repost.id === message.id) {
                    console.error('[selfies] Webhook repost did not match the selfie channel.');
                    return;
                }

                await message.delete();
                try {
                    await message.channel.threads.create({
                        name: 'Selfie discussion',
                        startMessage: repost.id,
                    });
                } catch (err) {
                    console.error(`[selfies] Failed to create a thread for repost ${repost.id}:`, err.message);
                }
                return;
            }

            await message.delete();
        } catch (err) {
            console.error(`[selfies] Failed to process message ${message.id}:`, err.message);
        }
    },
};
