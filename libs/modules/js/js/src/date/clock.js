export const Clock = Date;

export function localInstant(localMilliseconds) {
    // Read UTC fields on a representable day even at a range boundary.
    const day = localMilliseconds > 8640000000000000 ? 1 : localMilliseconds < -8640000000000000 ? -1 : 0;
    const wall = new Date(localMilliseconds - day * 86400000);
    if (Number.isNaN(wall.getTime())) {
        return localMilliseconds;
    }
    const year = wall.getUTCFullYear();
    const literal = year >= 0 && year <= 99;
    const date = new Date(
        literal ? year + 400 : year,
        wall.getUTCMonth(),
        wall.getUTCDate() + day,
        wall.getUTCHours(),
        wall.getUTCMinutes(),
        wall.getUTCSeconds(),
        wall.getUTCMilliseconds(),
    );
    if (literal) {
        date.setFullYear(year, wall.getUTCMonth(), wall.getUTCDate() + day);
    }
    // The common range check also rejects an instant clipped by Date.
    return Number.isNaN(date.getTime()) ? 8640000000000001 : date.getTime();
}
