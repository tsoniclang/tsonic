export function now() {
    return Date.now();
}

export function localOffset(milliseconds) {
    const date = new Date(milliseconds);
    const difference = date.getDate() - date.getUTCDate();
    const day = difference > 1 ? -1 : difference < -1 ? 1 : difference;
    const hour = date.getHours() - date.getUTCHours();
    const minute = date.getMinutes() - date.getUTCMinutes();
    return ((day * 24 + hour) * 60 + minute) * 60 + date.getSeconds() - date.getUTCSeconds();
}

export function localText(milliseconds) {
    return new Date(milliseconds).toString();
}

export function dateText(milliseconds) {
    return new Date(milliseconds).toDateString();
}

export function timeText(milliseconds) {
    return new Date(milliseconds).toTimeString();
}

export function localInstant(localMilliseconds) {
    // Read UTC fields on a representable day even at a range boundary.
    const day = localMilliseconds > 8640000000000000 ? 1 : localMilliseconds < -8640000000000000 ? -1 : 0;
    const wall = new Date(localMilliseconds - day * 86400000);
    if (Number.isNaN(wall.getTime())) return localMilliseconds;
    const year = wall.getUTCFullYear();
    const literal = year >= 0 && year <= 99;
    const date = new Date(literal ? year + 400 : year, wall.getUTCMonth(), wall.getUTCDate() + day,
        wall.getUTCHours(), wall.getUTCMinutes(), wall.getUTCSeconds(), wall.getUTCMilliseconds());
    if (literal) date.setFullYear(year, wall.getUTCMonth(), wall.getUTCDate() + day);
    // The common range check also rejects an instant clipped by Date.
    return Number.isNaN(date.getTime()) ? 8640000000000001 : date.getTime();
}
