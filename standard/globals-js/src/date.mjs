import { platformOptions, invalidValueFailure } from "./intl/options.mjs";
// Owns the native clock, local-time conversion and platform Date text helpers.

function platformDate(milliseconds) {
    return new Date(Number(milliseconds));
}

export function nativeNow() {
    return BigInt(globalThis.Date.now());
}

export function nativeLocalOffset(milliseconds) {
    const date = platformDate(milliseconds);
    const difference = date.getDate() - date.getUTCDate();
    const day = difference > 1 ? -1 : difference < -1 ? 1 : difference;
    const hour = date.getHours() - date.getUTCHours();
    const minute = date.getMinutes() - date.getUTCMinutes();
    return ((day * 24 + hour) * 60 + minute) * 60 + date.getSeconds() - date.getUTCSeconds();
}

export function nativeToUTCString(milliseconds) {
    return platformDate(milliseconds).toUTCString();
}

export function nativeToString(milliseconds) {
    return platformDate(milliseconds).toString();
}

export function nativeToDateString(milliseconds) {
    return platformDate(milliseconds).toDateString();
}

export function nativeToTimeString(milliseconds) {
    return platformDate(milliseconds).toTimeString();
}

function formatLocal(milliseconds, locale, options, method) {
    const date = platformDate(milliseconds);
    if (locale !== null) Intl.getCanonicalLocales(locale);
    try {
        return method.call(date, locale ?? undefined, platformOptions(options));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeLocaleString(milliseconds, locale, options) {
    return formatLocal(milliseconds, locale, options, Date.prototype.toLocaleString);
}

export function nativeLocaleDateString(milliseconds, locale, options) {
    return formatLocal(milliseconds, locale, options, Date.prototype.toLocaleDateString);
}

export function nativeLocaleTimeString(milliseconds, locale, options) {
    return formatLocal(milliseconds, locale, options, Date.prototype.toLocaleTimeString);
}

export function nativeLocalInstant(localMilliseconds) {
    // Read UTC fields on a representable day even at a range boundary.
    const day = localMilliseconds > 8640000000000000n ? 1 : localMilliseconds < -8640000000000000n ? -1 : 0;
    const wall = platformDate(localMilliseconds - BigInt(day * 86400000));
    if (Number.isNaN(wall.getTime())) return localMilliseconds;
    const year = wall.getUTCFullYear();
    const literal = year >= 0 && year <= 99;
    const date = new Date(literal ? year + 400 : year, wall.getUTCMonth(), wall.getUTCDate() + day,
        wall.getUTCHours(), wall.getUTCMinutes(), wall.getUTCSeconds(), wall.getUTCMilliseconds());
    if (literal) date.setFullYear(year, wall.getUTCMonth(), wall.getUTCDate() + day);
    // The common range check also rejects an instant clipped by Date.
    return Number.isNaN(date.getTime()) ? 8640000000000001n : BigInt(date.getTime());
}
