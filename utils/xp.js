const db = require('./database');
const { totalXpForLevel, levelFromXp, xpForNextLevel } = require('./levelCurve');

// ─── Tunables ──────────────────────────────────────────────
const BASE_XP_MIN = 50;   // per qualifying message, random
const BASE_XP_MAX = 80;
const VOICE_XP_MIN = 5;
const VOICE_XP_MAX = 10;
const MESSAGE_XP_COOLDOWN_MS = 30_000;

const BOOSTER_ROLE_ID = '1570531092702957721';
const BOOSTER_MULTIPLIER = 1.5;
const VANITY_ROLE_ID = '1570812942323032134';
const VANITY_MULTIPLIER = 1.2;

function progressFromXp(totalXp) {
    const level = levelFromXp(totalXp);
    const base = totalXpForLevel(level);
    const needed = xpForNextLevel(level);
    return { level, current: totalXp - base, needed, totalXp };
}

// ─── Multipliers ──────────────────────────────────────────
function streakMultiplier(streak) {
    return 1 + Math.max(0, streak) * 0.01;
}

function applyMultipliers(baseXp, { isBooster, hasVanity, streak }) {
    const boost = isBooster ? BOOSTER_MULTIPLIER : 1;
    const vanity = hasVanity ? VANITY_MULTIPLIER : 1;
    return Math.floor(baseXp * boost * vanity * streakMultiplier(streak));
}

// ─── Cooldown (in-memory) ─────────────────────────────────
// Map<`${guildId}:${userId}`, lastAwardMs>
const lastMessageXpAt = new Map();

/** True if the user is still on cooldown for message XP. */
function isOnMessageCooldown(guildId, userId, nowMs = Date.now()) {
    const t = lastMessageXpAt.get(`${guildId}:${userId}`);
    return t !== undefined && nowMs - t < MESSAGE_XP_COOLDOWN_MS;
}

/** Remaining cooldown ms (0 if off cooldown). */
function remainingMessageCooldown(guildId, userId, nowMs = Date.now()) {
    const t = lastMessageXpAt.get(`${guildId}:${userId}`);
    if (t === undefined) return 0;
    return Math.max(0, MESSAGE_XP_COOLDOWN_MS - (nowMs - t));
}

function markMessageXpAward(guildId, userId, nowMs = Date.now()) {
    lastMessageXpAt.set(`${guildId}:${userId}`, nowMs);
}

/** Returns a random integer in [min, max] inclusive. */
function randomBaseXp() {
    return randomInt(BASE_XP_MIN, BASE_XP_MAX);
}

function randomVoiceXp() {
    return randomInt(VOICE_XP_MIN, VOICE_XP_MAX);
}

function randomInt(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
}

// ─── XP granting ──────────────────────────────────────────
/**
 * Adds XP to a user, recomputes level.
 * @param {number} baseXp - already computed base (caller decides message vs voice)
 * @param {{ isBooster: boolean, hasVanity: boolean, streak: number }} opts
 */
function grantXp(guildId, userId, baseXp, { isBooster, hasVanity, streak }) {
    const gained = applyMultipliers(baseXp, { isBooster, hasVanity, streak });
    if (gained <= 0) return { xpGained: 0 };

    return adjustXp(guildId, userId, 'grant', gained);
}

const writeXp = db.transaction((guildId, userId, operation, amount) => {
    db.prepare(`
      INSERT INTO users (user_id, guild_id) VALUES (?, ?)
      ON CONFLICT(user_id, guild_id) DO NOTHING
    `).run(userId, guildId);

    const before = db.prepare(
        'SELECT xp, level FROM users WHERE user_id = ? AND guild_id = ?'
    ).get(userId, guildId);

    let newTotal;
    switch (operation) {
        case 'grant': newTotal = before.xp + amount; break;
        case 'remove': newTotal = Math.max(0, before.xp - amount); break;
        case 'set': newTotal = amount; break;
        case 'reset': newTotal = 0; break;
        default: throw new RangeError('Unknown XP operation');
    }
    if (!Number.isSafeInteger(newTotal)) throw new RangeError('XP total exceeds the supported range');
    const newLevel = levelFromXp(newTotal);

    db.prepare(`
      UPDATE users SET xp = ?, level = ? WHERE user_id = ? AND guild_id = ?
    `).run(newTotal, newLevel, userId, guildId);

    return {
        xpGained: newTotal - before.xp,
        oldLevel: before.level,
        newLevel,
        leveledUp: newLevel > before.level,
        totalXp: newTotal,
        level: newLevel,
    };
});

function adjustXp(guildId, userId, operation, amount = 0) {
    if (!Number.isSafeInteger(amount) || amount < 0) throw new RangeError('Invalid XP amount');
    return writeXp.immediate(guildId, userId, operation, amount);
}

module.exports = {
    BASE_XP_MIN,
    BASE_XP_MAX,
    VOICE_XP_MIN,
    VOICE_XP_MAX,
    randomVoiceXp,
    MESSAGE_XP_COOLDOWN_MS,
    BOOSTER_ROLE_ID,
    BOOSTER_MULTIPLIER,
    VANITY_ROLE_ID,
    VANITY_MULTIPLIER,
    totalXpForLevel,
    levelFromXp,
    xpForNextLevel,
    progressFromXp,
    streakMultiplier,
    applyMultipliers,
    isOnMessageCooldown,
    remainingMessageCooldown,
    markMessageXpAward,
    randomBaseXp,
    grantXp,
    adjustXp,
};