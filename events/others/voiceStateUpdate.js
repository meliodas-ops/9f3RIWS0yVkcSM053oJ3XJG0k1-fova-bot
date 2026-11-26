const { Events } = require('discord.js');
const db = require('../../utils/database');

module.exports = {
    name: Events.VoiceStateUpdate,
    execute(oldState, newState) {
        const guildId = newState.guild?.id ?? oldState.guild?.id;
        const userId = newState.id ?? oldState.id;
        if (!guildId || !userId) return;

        if (!oldState.channelId || oldState.channelId === newState.channelId) return;

        db.prepare(
            'DELETE FROM voice_sessions WHERE guild_id = ? AND user_id = ?'
        ).run(guildId, userId);
    },
};
