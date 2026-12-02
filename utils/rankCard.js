const sharp = require('sharp');

const bannerUrl = 'https://ik.imagekit.io/hxvezoqrx/discord.ggFoVe.png';
let banner;

async function download(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`Image request failed (${response.status})`);
    return Buffer.from(await response.arrayBuffer());
}

function escapeText(value) {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

module.exports = async function renderCard(member, target, p, rank, boosts = []) {
    banner ??= download(bannerUrl).then(data => sharp(data).resize(800, 300).png().toBuffer())
        .catch(error => { banner = undefined; throw error; });
    const mask = Buffer.from('<svg width="132" height="132"><circle cx="66" cy="66" r="66" fill="white"/></svg>');
    const avatarUrl = (member || target).displayAvatarURL({ extension: 'png', size: 256 });
    const [background, avatar] = await Promise.all([
        banner,
        download(avatarUrl).then(data => sharp(data).resize(132, 132)
            .composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer()),
    ]);
    const fill = Math.round(548 * Math.max(0, Math.min(1, p.current / p.needed)));
    const name = target.username;
    // Fit wide glyphs as well as long names within the space before the level badge.
    const nameImage = await sharp({ text: {
        text: `<span foreground="white">${escapeText(name)}</span>`, font: 'sans-serif bold 32', rgba: true,
    } }).resize({ width: 435, height: 39, fit: 'inside', withoutEnlargement: true })
        .png().toBuffer();
    const nameSilhouette = await sharp(nameImage).linear([0, 0, 0, 1], [32, 24, 43, 0]).png().toBuffer();
    const nameOutline = [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [-1, 1], [1, -1], [1, 1]]
        .map(([dx, dy]) => ({ input: nameSilhouette, left: 200 + dx, top: 78 + dy }));
    const overlay = Buffer.from(`<svg width="800" height="300" xmlns="http://www.w3.org/2000/svg">
        <style>text { stroke: #20182b; stroke-width: 2.5px; stroke-linejoin: round; paint-order: stroke fill; }</style>
        <defs><linearGradient id="progress"><stop stop-color="#71549f"/><stop offset="1" stop-color="#a074c3"/></linearGradient></defs>
        <circle cx="100" cy="151" r="70" fill="#dabdf5" stroke="#20182b" stroke-width="4"/>
        <g font-family="sans-serif" font-weight="bold" fill="#fff">
            <text x="200" y="145" font-size="23" fill="#ead3ff">${rank ? '#' + rank : 'Unranked'}</text>
            <text x="200" y="175" font-size="18">Total XP: ${p.totalXp.toLocaleString()}</text>
            <circle cx="700" cy="101" r="39" fill="#77568f" stroke="#fff" stroke-width="3"/>
            <text x="700" y="109" text-anchor="middle" font-size="25">${p.level}</text>
            <text x="700" y="163" text-anchor="middle" font-size="14">LEVEL</text>
            <rect x="200" y="213" width="548" height="27" rx="13" fill="#211a31" stroke="#dac7ec"/>
            <rect x="200" y="214" width="${fill}" height="25" rx="12" fill="url(#progress)"/>
            <text x="474" y="232" text-anchor="middle" font-size="15">${p.current.toLocaleString()} / ${p.needed.toLocaleString()} XP</text>
            <text x="200" y="267" font-size="16">XP boosts: ${boosts.join(' · ') || 'None'}</text>
        </g></svg>`);
    return sharp(background).composite([{ input: overlay }, { input: avatar, left: 34, top: 85 },
        ...nameOutline, { input: nameImage, left: 200, top: 78 }]).png().toBuffer();
};
