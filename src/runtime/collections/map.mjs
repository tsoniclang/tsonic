import { missing } from "./fault.mjs";

// A map goes from a key to an entry { key, value }, so that the value has a place that can be lent and changed.
export function entry(map, key, operation, site, start, end) {
    const found = map.get(key);
    if (found === undefined) missing(operation, site, start, end);
    return found;
}

// The value of an entry. Without one these functions give `undefined`, which no value is.
export function get(map, key) {
    const found = map.get(key);
    return found === undefined ? undefined : found.value;
}

// Adds a value, or replaces one and keeps its place in the order. `release` drops the old value, or is null if it needs none.
// Install only after the end, even if the end failed.
export function put(map, key, value, release) {
    const found = map.get(key);
    if (found === undefined) {
        map.set(key, { key, value });
        return;
    }
    try {
        if (release !== null) release(found.value);
    } finally {
        found.value = value;
    }
}

// The same, but gives the old value.
export function replace(map, key, value) {
    const found = map.get(key);
    if (found === undefined) {
        map.set(key, { key, value });
        return undefined;
    }
    const old = found.value;
    found.value = value;
    return old;
}

export function take(map, key) {
    const found = map.get(key);
    if (found === undefined) return undefined;
    map.delete(key);
    return found.value;
}

// Whether the key is new.
export function include(set, key) {
    if (set.has(key)) return false;
    set.add(key);
    return true;
}

// Empties the map and releases the values, the last one first. After an error the others are released too, and the last
// error is thrown.
export function clearMap(map, release) {
    const entries = Array.from(map.values());
    map.clear();
    let failed = false, last;
    while (entries.length !== 0) {
        try {
            release(entries.pop().value);
        } catch (error) {
            failed = true;
            last = error;
        }
    }
    if (failed) throw last;
}

// Empties the map and leaves its values in `work`, the last one on top.
export function spreadMap(map, step, work) {
    for (const entry of map.values()) work.push(step, entry.value);
    map.clear();
}

// The place of a loop in a map or a set that does not change. `value` is an entry of a map, or a key of a set.
class Cursor {
    constructor(rest) {
        this.rest = rest;
        this.done = false;
        this.value = undefined;
    }
}

export function first(map) { return following(new Cursor(map.values())); }

export function following(cursor) {
    const { done, value } = cursor.rest.next();
    cursor.done = done;
    cursor.value = value;
    return cursor;
}
