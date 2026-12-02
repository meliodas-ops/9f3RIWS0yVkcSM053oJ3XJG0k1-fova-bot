// Level L costs 100L + 75 XP to advance. Summing earlier costs gives 50L² + 25L.
function totalXpForLevel(level) {
    return level * (50 * level + 25);
}

function levelFromXp(totalXp) {
    return Math.floor((Math.sqrt(1 + 0.32 * Math.max(0, totalXp)) - 1) / 4);
}

function xpForNextLevel(level) {
    return 100 * level + 75;
}

module.exports = { totalXpForLevel, levelFromXp, xpForNextLevel };
