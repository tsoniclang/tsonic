import { Map, Set } from "common:collections";

// Counts how often each of 64 keys occurs.
export function counted(n: uint32): int32 {
    let counts = new Map<int32, int32>();
    for (let i: uint32 = 0; i < n; i += 1) {
        const key = int32(i & 63);
        if (counts.containsKey(key)) {
            counts[key] += 1;
        } else {
            counts.set(key, 1);
        }
    }
    let sum: int32 = 0;
    for (const entry of counts) {
        sum += entry.value;
    }
    return sum;
}

// Goes through a map with 64 entries again and again.
export function walked(n: uint32): int32 {
    let rows = new Map<int32, int32>();
    for (let i: int32 = 0; i < 64; i += 1) {
        rows.set(i, i);
    }
    let sum: int32 = 0;
    for (let done: uint32 = 0; done < n; done += 64) {
        for (const entry of rows) {
            sum += entry.key ^ entry.value ^ int32(done);
        }
    }
    return sum;
}

// The same for a map in which 64 of 4096 entries are left.
export function thinned(n: uint32): int32 {
    let rows = new Map<int32, int32>();
    for (let i: int32 = 0; i < 4096; i += 1) {
        rows.set(i, i);
    }
    for (let i: int32 = 0; i < 4096; i += 1) {
        if ((i & 63) !== 0) {
            rows.remove(i);
        }
    }
    let sum: int32 = 0;
    for (let done: uint32 = 0; done < n; done += 64) {
        for (const entry of rows) {
            sum += entry.key ^ entry.value ^ int32(done);
        }
    }
    return sum;
}

export function collected(n: uint32): int32 {
    let seen = new Set<int32>();
    let twice: int32 = 0;
    for (let i: uint32 = 0; i < n; i += 1) {
        if (!seen.insert(int32(i & 1023))) {
            twice += 1;
        }
    }
    return twice;
}
