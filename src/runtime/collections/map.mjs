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
    const keys = Array.from(map.keys());
    let failed = false, last;
    while (keys.length !== 0) {
        try {
            release(take(map, keys[keys.length - 1]));
        } catch (error) {
            failed = true;
            last = error;
        }
        keys.pop();
    }
    if (failed) throw last;
}

// Keep the current key until the entire value tree has ended, including after a failure.
function resume(cursor, work) {
    cursor.keys.pop();
    schedule(cursor, work);
}

function schedule(cursor, work) {
    const { map, keys, step } = cursor;
    if (keys.length === 0) return;
    const value = take(map, keys[keys.length - 1]);
    work.push(resume, cursor, step, value);
}

export function spreadMap(map, step, work) {
    schedule({ map, step, keys: Array.from(map.keys()) }, work);
}
