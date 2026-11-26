const { Events } = require('discord.js');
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
            <text x="50%" y="${height / 2 + fontSize * 0.3}" text-anchor="middle"
                font-family="sans-serif" font-size="${fontSize}" font-weight="bold"
                fill="#161616" fill-opacity="0.45">${VANITY_TEXT}</text>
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
                const repost = await message.channel.send({ files });

                try {
                    await repost.startThread({ name: 'Selfie discussion' });
                } catch (err) {
                    console.error(`[selfies] Failed to create a thread for repost ${repost.id}:`, err.message);
                }
            }

            await message.delete();
        } catch (err) {
            console.error(`[selfies] Failed to process message ${message.id}:`, err.message);
        }
    },
};
