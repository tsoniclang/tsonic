// The loops as one would write them by hand: the same inputs, wrapping, information in an error, counts of owners and
// locks as in the Tsonic programs, and nothing slower than necessary.
import { threadId } from "node:worker_threads";

export function scalar(n) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
        sum = (sum + i) | 0;
    }
    return sum;
}

function fault(category, operation, start, end) {
    const error = new RangeError(category);
    Object.assign(error, { category, operation, start, end, packageInstance: "project", source: "loops.ts" });
    throw error;
}

export function guarded(n) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
        sum += i & 7;
        if (sum !== (sum | 0)) {
            fault("Overflow", "Add", 321, 339);
        }
    }
    return sum;
}

export function indexed(n, row) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
        const k = i & 7;
        if (k >= 8) {
            fault("Bounds", "Index", 506, 516);
        }
        sum = (sum + row[k]) | 0;
    }
    return sum;
}

function bump(counter, by) {
    counter.value = (counter.value + by) | 0;
}
export function location(n) {
    const counter = { value: 0 };
    for (let i = 0; i < n; i++) {
        bump(counter, i);
    }
    return counter.value;
}

class Unit {
    step(i) {
        return (i + 1) | 0;
    }
}
class Pair {
    step(i) {
        return (i + 2) | 0;
    }
}
export function specialized(n) {
    const item = new Unit();
    let sum = 0;
    for (let i = 0; i < n; i++) {
        sum = (sum + item.step(i)) | 0;
    }
    return sum;
}
export function dispatch(n, first) {
    const item = first ? new Unit() : new Pair();
    let sum = 0;
    for (let i = 0; i < n; i++) {
        sum = (sum + item.step(i)) | 0;
    }
    return sum;
}
function fold(n, f) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
        sum = (sum + f(i)) | 0;
    }
    return sum;
}
export function closure(n, delta) {
    return fold(n, i => (i + delta) | 0);
}

export function cleanup(n) {
    const counter = { value: 0 };
    for (let i = 0; i < n; i++) {
        try {
            if (i === 7) {
                continue;
            }
        } finally {
            counter.value = (counter.value + 1) | 0;
        }
    }
    return counter.value;
}

function cell(initial) {
    const x = new Int32Array(new SharedArrayBuffer(4));
    Atomics.store(x, 0, initial);
    return x;
}
export function atomic(n) {
    const x = cell(0);
    for (let i = 0; i < n; i++) {
        Atomics.store(x, 0, (Atomics.load(x, 0) + 1) | 0);
    }
    return Atomics.load(x, 0);
}

function increment(m, update) {
    for (;;) {
        const owner = Atomics.compareExchange(m.owner, 0, 0, threadId);
        if (owner === 0) {
            break;
        }
        if (owner === threadId) {
            throw new Error("LockReentry");
        }
        Atomics.wait(m.owner, 0, owner);
    }
    try {
        const next = (m.data.getInt32(0, true) + update) | 0;
        m.data.setInt32(0, next, true);
        return next;
    } finally {
        Atomics.store(m.owner, 0, 0);
        Atomics.notify(m.owner, 0, 1);
    }
}
export function locked(n) {
    const buffer = new SharedArrayBuffer(8);
    const m = { owner: new Int32Array(buffer, 0, 1), data: new DataView(buffer, 4) };
    for (let i = 0; i < n; i++) {
        increment(m, 1);
    }
    return increment(m, 0);
}

function closeCopy(h) {
    try {
        return h.value.value;
    } finally {
        h.owners -= 1;
    }
}
export function retain(n) {
    const h = { owners: 1, value: { value: 1 } };
    let sum = 0;
    try {
        for (let i = 0; i < n; i++) {
            h.owners += 1;
            sum = (sum + closeCopy(h)) | 0;
        }
        return sum;
    } finally {
        h.owners -= 1;
    }
}
export function upgrade(n) {
    const h = { owners: 1, value: { value: 1 } };
    let sum = 0;
    try {
        for (let i = 0; i < n; i++) {
            if (h.owners === 0) {
                continue;
            }
            h.owners += 1;
            sum = (sum + closeCopy(h)) | 0;
        }
        return sum;
    } finally {
        h.owners -= 1;
    }
}

function workerHandle() {
    const owners = new BigUint64Array(new SharedArrayBuffer(8));
    Atomics.store(owners, 0, 1n);
    return { owners, value: cell(1) };
}
function readAndClose(h) {
    try {
        return Atomics.load(h.value, 0);
    } finally {
        Atomics.sub(h.owners, 0, 1n);
    }
}
export function workerRetain(n) {
    const h = workerHandle();
    let sum = 0;
    try {
        for (let i = 0; i < n; i++) {
            Atomics.add(h.owners, 0, 1n);
            sum = (sum + readAndClose(h)) | 0;
        }
        return sum;
    } finally {
        Atomics.sub(h.owners, 0, 1n);
    }
}
export function workerUpgrade(n) {
    const h = workerHandle();
    let sum = 0;
    try {
        for (let i = 0; i < n; i++) {
            let count = Atomics.load(h.owners, 0);
            while (count !== 0n) {
                const old = Atomics.compareExchange(h.owners, 0, count, count + 1n);
                if (old === count) {
                    sum = (sum + readAndClose(h)) | 0;
                    break;
                }
                count = old;
            }
        }
        return sum;
    } finally {
        Atomics.sub(h.owners, 0, 1n);
    }
}

// A map whose values have no place of their own, as one writes it in JavaScript.
export function counted(n) {
    const counts = new Map();
    for (let i = 0; i < n; i++) {
        const key = i & 63,
            found = counts.get(key);
        if (found === undefined) {
            counts.set(key, 1);
        } else {
            counts.set(key, (found + 1) | 0);
        }
    }
    let sum = 0;
    for (const value of counts.values()) {
        sum = (sum + value) | 0;
    }
    return sum;
}

export function walked(n) {
    const rows = new Map();
    for (let i = 0; i < 64; i++) {
        rows.set(i, i);
    }
    let sum = 0;
    for (let done = 0; done < n; done += 64) {
        for (const [key, value] of rows) {
            sum = (sum + (key ^ value ^ done)) | 0;
        }
    }
    return sum;
}

export function thinned(n) {
    const rows = new Map();
    for (let i = 0; i < 4096; i++) {
        rows.set(i, i);
    }
    for (let i = 0; i < 4096; i++) {
        if ((i & 63) !== 0) {
            rows.delete(i);
        }
    }
    let sum = 0;
    for (let done = 0; done < n; done += 64) {
        for (const [key, value] of rows) {
            sum = (sum + (key ^ value ^ done)) | 0;
        }
    }
    return sum;
}

export function collected(n) {
    const seen = new Set();
    let twice = 0;
    for (let i = 0; i < n; i++) {
        const key = i & 1023;
        if (seen.has(key)) {
            twice++;
        } else {
            seen.add(key);
        }
    }
    return twice;
}
