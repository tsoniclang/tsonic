import { Sequence, AsyncSequence } from "lang:sequences";
import { tick } from "./clock";

// Items of a sequence, and tasks that have ended when they are waited for.
function* numbers(count: owned<int32>): Sequence<int32> {
    for (let i: int32 = 0; i < count; i += 1) {
        if (i % 3 !== 0) {
            yield i;
        }
    }
}

export function items(count: int32): int64 {
    let sum: int64 = 0;
    for (const item of numbers(count)) {
        sum += int64(item);
    }
    return sum;
}

async function first(value: int32): Task<int32> {
    return value % 7;
}
async function second(value: int32): Task<int32> {
    return (await first(value)) + 1;
}
async function third(value: int32): Task<int32> {
    return (await second(value)) + 1;
}
async function fourth(value: int32): Task<int32> {
    return (await third(value)) + 1;
}
async function fifth(value: int32): Task<int32> {
    return (await fourth(value)) + 1;
}

export async function nested(count: int32): Task<int32> {
    let sum: int32 = 0;
    for (let i: int32 = 0; i < count; i += 1) {
        sum = (sum % 1000) + (await fifth(i));
    }
    return sum;
}

async function* immediate(count: owned<int32>): AsyncSequence<int32> {
    for (let i: int32 = 0; i < count; i += 1) {
        if (i % 3 !== 0) {
            yield i;
        }
    }
}
export async function asyncReady(count: int32): Task<int64> {
    let sum: int64 = 0;
    for await (const item of immediate(count)) {
        sum += int64(item);
    }
    return sum;
}

async function* periodic(count: owned<int32>): AsyncSequence<int32> {
    for (let i: int32 = 0; i < count; i += 1) {
        if ((i & 1023) === 0) {
            await tick();
        }
        if (i % 3 !== 0) {
            yield i;
        }
    }
}
export async function asyncWaiting(count: int32): Task<int64> {
    let sum: int64 = 0;
    for await (const item of periodic(count)) {
        sum += int64(item);
    }
    return sum;
}

export async function bodyWaiting(count: int32): Task<int64> {
    let sum: int64 = 0;
    for (const item of numbers(count)) {
        if ((item & 1023) === 0) {
            await tick();
        }
        sum += int64(item);
    }
    return sum;
}

function* through(count: owned<int32>): Sequence<int32> {
    yield* numbers(count);
}
export function delegated(count: int32): int64 {
    let sum: int64 = 0;
    for (const item of through(count)) {
        sum += int64(item);
    }
    return sum;
}

function* branch(lo: owned<int32>, hi: owned<int32>): Sequence<int32> {
    if (hi - lo <= 64) {
        for (let i: int32 = lo; i < hi; i += 1) {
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
export function tree(count: int32): int64 {
    let sum: int64 = 0;
    for (const item of branch(0, count)) {
        sum += int64(item);
    }
    return sum;
}

function consume(items: owned<Sequence<int32>>): int64 {
    let sum: int64 = 0;
    for (const item of move(items)) {
        sum += int64(item);
    }
    return sum;
}
export function passed(count: int32): int64 {
    return consume(numbers(count));
}

class Holder {
    items: Sequence<int32>;
    constructor(items: owned<Sequence<int32>>) {
        this.items = move(items);
    }
}
export function stored(count: int32): int64 {
    const holder = new Holder(numbers(count));
    let sum: int64 = 0;
    const { items } = move(holder);
    for (const item of move(items)) {
        sum += int64(item);
    }
    return sum;
}

export function repeated(count: int32): int64 {
    let sum: int64 = 0;
    for (const item of numbers(count)) {
        if (item > count >> 1) {
            break;
        }
        sum += int64(item);
    }
    for (const item of numbers(count)) {
        sum += int64(item);
    }
    return sum;
}
