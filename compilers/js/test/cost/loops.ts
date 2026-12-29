import { add } from "common:checked";
import { drop } from "lang:classes";

export function scalar(n: uint32): int32 {
    let sum: int32 = 0;
    for (let i: uint32 = 0; i < n; i += 1) {
        sum += int32(i);
    }
    return sum;
}

export function guarded(n: uint32): int32 {
    let sum: int32 = 0;
    for (let i: uint32 = 0; i < n; i += 1) {
        sum = add(sum, int32(i & 7));
    }
    return sum;
}

export function indexed(n: uint32, row: int32[8]): int32 {
    let sum: int32 = 0;
    for (let i: uint32 = 0; i < n; i += 1) {
        sum += row[i & 7];
    }
    return sum;
}

class Counter {
    value: int32;
    constructor(initial: int32) {
        this.value = initial;
    }
}

function bump(x: mut<int32>, by: int32): void {
    x += by;
}

export function location(n: uint32): int32 {
    let counter = new Counter(0);
    for (let i: uint32 = 0; i < n; i += 1) {
        bump(counter.value, int32(i));
    }
    return counter.value;
}

interface Delta {
    step(i: int32): int32;
}
class Unit implements Delta {
    step(i: int32): int32 {
        return i + 1;
    }
}
class Pair implements Delta {
    step(i: int32): int32 {
        return i + 2;
    }
}
function steps<T extends Delta>(item: T, n: uint32): int32 {
    let sum: int32 = 0;
    for (let i: uint32 = 0; i < n; i += 1) {
        sum += item.step(int32(i));
    }
    return sum;
}

export function specialized(n: uint32): int32 {
    return steps(new Unit(), n);
}

function choose(first: boolean): Delta {
    if (first) {
        return new Unit();
    }
    return new Pair();
}
export function dispatch(n: uint32, first: boolean): int32 {
    const item = choose(first);
    let sum: int32 = 0;
    for (let i: uint32 = 0; i < n; i += 1) {
        sum += item.step(int32(i));
    }
    return sum;
}

function fold(n: uint32, f: (i: int32) => int32): int32 {
    let sum: int32 = 0;
    for (let i: uint32 = 0; i < n; i += 1) {
        sum += f(int32(i));
    }
    return sum;
}
export function closure(n: uint32, delta: int32): int32 {
    return fold(n, (i: int32) => i + delta);
}

class Ticket {
    counter: mut<Counter>;
    constructor(counter: mut<Counter>) {
        this.counter = counter;
    }
    @drop finish(this: mut<Ticket>): void {
        this.counter.value += 1;
    }
}

export function cleanup(n: uint32): int32 {
    let counter = new Counter(0);
    for (let i: uint32 = 0; i < n; i += 1) {
        const ticket = new Ticket(counter);
        if (i === 7) {
            continue;
        }
    }
    return counter.value;
}
