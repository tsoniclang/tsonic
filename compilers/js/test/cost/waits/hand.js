import { tick } from "./clock.mjs";

function* numbers(count) {
    for (let i = 0; i < count; i++) {
        if (i % 3 !== 0) {
            yield i;
        }
    }
}

export function items(count) {
    let sum = 0n;
    for (const item of numbers(count)) {
        sum = BigInt.asIntN(64, sum + BigInt(item));
    }
    return sum;
}

async function first(value) {
    return value % 7;
}
async function second(value) {
    return (await first(value)) + 1;
}
async function third(value) {
    return (await second(value)) + 1;
}
async function fourth(value) {
    return (await third(value)) + 1;
}
async function fifth(value) {
    return (await fourth(value)) + 1;
}

export async function nested(count) {
    let sum = 0;
    for (let i = 0; i < count; i++) {
        sum = (sum % 1000) + (await fifth(i));
    }
    return sum;
}

async function* immediate(count) {
    for (let i = 0; i < count; i++) {
        if (i % 3 !== 0) {
            yield i;
        }
    }
}

export async function asyncReady(count) {
    let sum = 0n;
    for await (const item of immediate(count)) {
        sum = BigInt.asIntN(64, sum + BigInt(item));
    }
    return sum;
}

async function* periodic(count) {
    for (let i = 0; i < count; i++) {
        if ((i & 1023) === 0) {
            await tick();
        }
        if (i % 3 !== 0) {
            yield i;
        }
    }
}

export async function asyncWaiting(count) {
    let sum = 0n;
    for await (const item of periodic(count)) {
        sum = BigInt.asIntN(64, sum + BigInt(item));
    }
    return sum;
}

export async function bodyWaiting(count) {
    let sum = 0n;
    for (const item of numbers(count)) {
        if ((item & 1023) === 0) {
            await tick();
        }
        sum = BigInt.asIntN(64, sum + BigInt(item));
    }
    return sum;
}

function* through(count) {
    yield* numbers(count);
}

export function delegated(count) {
    let sum = 0n;
    for (const item of through(count)) {
        sum = BigInt.asIntN(64, sum + BigInt(item));
    }
    return sum;
}

function* branch(lo, hi) {
    if (hi - lo <= 64) {
        for (let i = lo; i < hi; i++) {
            if (i % 3 !== 0) {
                yield i;
            }
        }
    } else {
        const mid = lo + ((hi - lo) >> 1);
        yield* branch(lo, mid);
        yield* branch(mid, hi);
    }
}

export function tree(count) {
    let sum = 0n;
    for (const item of branch(0, count)) {
        sum = BigInt.asIntN(64, sum + BigInt(item));
    }
    return sum;
}

function consume(sequence) {
    let sum = 0n;
    for (const item of sequence) {
        sum = BigInt.asIntN(64, sum + BigInt(item));
    }
    return sum;
}

export function passed(count) {
    return consume(numbers(count));
}

export function stored(count) {
    const holder = { items: numbers(count) };
    const { items } = holder;
    let sum = 0n;
    for (const item of items) {
        sum = BigInt.asIntN(64, sum + BigInt(item));
    }
    return sum;
}

export function repeated(count) {
    let sum = 0n;
    for (const item of numbers(count)) {
        if (item > count >> 1) {
            break;
        }
        sum = BigInt.asIntN(64, sum + BigInt(item));
    }
    for (const item of numbers(count)) {
        sum = BigInt.asIntN(64, sum + BigInt(item));
    }
    return sum;
}
