// Each test loads its own copy. drain and callKept also separate calls in one test.
let log = [];
let saved;

export function reset(base, key) {
    base[key].id += 1;
}
export function record(n) {
    log.push(n);
}
export function notes() {
    const taken = log;
    log = [];
    return taken;
}
export function drain() {
    return notes().reduce((sum, value) => sum + value, 0);
}
export function failClose() {
    record(1);
    throw new Error("close");
}

export function started(items) {
    if (items.next().done) {
        throw new Error("Expected a yield before release");
    }
    return items;
}

export function abs(value) {
    return typeof value === "boolean" ? truth(value) : magnitude(value);
}
export function magnitude(n) {
    return Math.abs(n);
}
export function truth(flag) {
    return flag;
}
export function apply(f) {
    return f();
}

export function keep(f) {
    const previous = saved;
    saved = f;
    previous?.release?.();
}

export function callKept() {
    const f = saved;
    saved = undefined;
    try {
        return f();
    } finally {
        f.release?.();
    }
}

export class B {
    constructor(n) {
        this.n = n;
    }
    value() {
        return this.n;
    }
}

export function size(path) {
    return path.length;
}
export function join({ data, start, count }) {
    return data.slice(start, start + count).join("/");
}
export function mode(name) {
    if (name === "r") {
        return 1;
    }
    if (name === "w") {
        return 2;
    }
    throw new Error("unknown mode");
}
export function stop() {
    throw new Error("stop");
}
export function same(value) {
    return value;
}
export function first(value, other) {
    return value;
}

export function invoke(call) {
    try {
        return call();
    } finally {
        call.release?.();
    }
}
export function twice(base, key) {
    base[key]();
    base[key]();
}
export function each(calls) {
    try {
        for (const call of calls) {
            call();
        }
    } finally {
        for (let i = calls.length - 1; i >= 0; --i) {
            calls[i].release?.();
        }
    }
}
export function map({ data, start, count }, call) {
    try {
        return data.slice(start, start + count).map(value => call(value));
    } finally {
        call.release?.();
    }
}

export function consumer() {
    return (n, next) => {
        record(n);
        invoke(next);
    };
}
export function nested() {
    return a => {
        a();
        return invoke;
    };
}
export function forward() {
    return invoke;
}
export function laterCall(call) {
    const later = () => {
        call();
        return "called";
    };
    later.release = () => call.release?.();
    return later;
}

export class Stats {
    constructor(path) {
        this.path = path;
    }
    size() {
        return size(this.path);
    }
    time(zone) {
        return size(zone);
    }
}
export function point(x) {
    return { x, y: null };
}
export class Port {
    constructor(address = 0n) {
        this.address = address;
    }
    raw(offset) {
        return this.address + BigInt(offset);
    }
}
export class Left {
    value = 2;
}
export class Right {
    value = 3;
}
export function add(left, right) {
    return left.value + right.value;
}
export class Cell {
    constructor(value) {
        this.value = value;
    }
    get() {
        return this.value;
    }
    echo(input) {
        return input;
    }
}
export class Deque {
    items = [];
    count() {
        return this.items.length;
    }
    push(value) {
        this.items.push(value);
    }
    pop() {
        return this.items.pop() ?? null;
    }
}
export class It {
    next() {
        return null;
    }
    name() {
        return "empty";
    }
}
export class Conn {
    active = true;
    go() {
        if (!this.active) {
            throw new Error("closed");
        }
        record(1);
    }
    close() {
        if (!this.active) {
            throw new Error("closed twice");
        }
        this.active = false;
        record(10);
    }
}

const values = new Map();
export function writeUnknown(key, value) {
    values.set(key, value);
}
export function readUnknown(key) {
    return values.get(key) ?? null;
}

// The native callback takes the owner as its hidden last argument.
export class Executor {
    enter(job) {
        job(this);
    }

    close() {}
}
