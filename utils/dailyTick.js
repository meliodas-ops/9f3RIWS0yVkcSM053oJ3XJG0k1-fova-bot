const db = require('./database');
const { dayKey } = require('./time');
const { postDailyLeaderboards } = require('./dailyLeaderboards');

const KV_KEY = 'daily_leaderboard_last_post';

function getLastPostDay() {
    const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(KV_KEY);
    return row ? row.value : null;
}

/** Previous calendar day (Warsaw) for a given Date. */
function yesterdayKey(now = new Date()) {
    const today = dayKey(now);
    const [y, m, d] = today.split('-').map(Number);
    const prev = new Date(Date.UTC(y, m - 1, d - 1, 12));
    return dayKey(prev);
}

/**
 * Called every 60s. If a new Warsaw day has begun and we haven't posted the
 * previous day's leaderboards yet, do it for every guild.
 */
let running = false;
async function runDailyTick(client) {
    const now = new Date();
    // Honor the previous scheduler's marker on the day of the upgrade.
    if (running || getLastPostDay() === dayKey(now)) return;
    running = true;
    try {
        const target = yesterdayKey(now);
        for (const guild of client.guilds.cache.values()) {
            try {
                await postDailyLeaderboards(guild, target);
            } catch (err) {
                console.error(`[dailyTick] ${guild.id}:`, err);
            }
        }
    } finally {
        running = false;
    }
}

module.exports = { runDailyTick, getLastPostDay, yesterdayKey };
