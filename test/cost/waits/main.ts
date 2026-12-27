// Items of a sequence, and tasks that have ended when they are waited for.
function* numbers(count: owned<int32>): Sequence<int32> {
    for (let i: int32 = 0; i < count; i += 1) if (i % 3 !== 0) yield i;
}

export function items(count: int32): int64 {
    let sum: int64 = 0;
    for (const item of numbers(count)) sum += int64(item);
    return sum;
}

export function early(count: int32): int64 {
    let sum: int64 = 0;
    for (const item of numbers(count)) {
        if (item > (count >> 1)) break;
        sum += int64(item);
    }
    return sum;
}

async function first(value: int32): Task<int32> { return value % 7; }
async function second(value: int32): Task<int32> { return await first(value) + 1; }
async function third(value: int32): Task<int32> { return await second(value) + 1; }
async function fourth(value: int32): Task<int32> { return await third(value) + 1; }
async function fifth(value: int32): Task<int32> { return await fourth(value) + 1; }

export async function nested(count: int32): Task<int32> {
    let sum: int32 = 0;
    for (let i: int32 = 0; i < count; i += 1) sum = sum % 1000 + await fifth(i);
    return sum;
}

export function returned(count: int32): int64 {
    let sum: int64 = 0;
    for (const item of numbers(count)) {
        if (item > (count >> 1)) return sum;
        sum += int64(item);
    }
    return -1;
}

export function throwing(count: int32): int64 {
    let sum: int64 = 0;
    const stop = (count >> 1) + 1;
    try {
        for (const item of numbers(count)) sum += int64(100000 / (item - stop));
    } catch (e) {
        return sum;
    }
    return -1;
}

export function continued(count: int32): int64 {
    let sum: int64 = 0;
    outer: for (let turn: int32 = 0; turn < 2; turn += 1) {
        for (const item of numbers(count)) {
            if (item > (count >> 1)) continue outer;
            sum += int64(item);
        }
        return -1;
    }
    return sum;
}
