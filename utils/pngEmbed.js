const {
    ContainerBuilder,
    TextDisplayBuilder,
} = require('discord.js');

const BOOSTER_ROLE_ID = '1570531092702957721';

function buildPngContainer() {
    return new ContainerBuilder()
        .setAccentColor(0xEB459E)
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                [
                    '## PNG/GIF',
                    `Wysyłanie obrazów PNG i GIF jest dostępne dla osób z rangą <@&${BOOSTER_ROLE_ID}> lub z poziomem 5 i wyższym.`,
                ].join('\n'),
            ),
        );
}

module.exports = { buildPngContainer };