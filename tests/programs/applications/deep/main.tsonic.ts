// Values inside each other, 300,000 deep. A release by recursion would need more than the native stack has.
import { Rc } from "common:rc";
import { Map } from "common:collections";
import { drop, reference } from "lang:classes";
import { print } from "./console.js";

const depth: int32 = 300_000;
// Rc and Map release their content inside of their own hook, one nested call for each level.
const nested: int32 = 1_000;

// The next one is the last part.
@reference
class Last {
    n: int32;
    next: Last | null;
    constructor(n: int32, next: owned<Last | null>) {
        this.n = n;
        this.next = move(next);
    }
}

class Mark {
    n: int32;
    text: string;
    constructor(n: int32) {
        this.n = n;
        this.text = `number ${n}`;
    }
    @drop end(this: mut<Mark>): void {
        if (this.n % 100_000 === 1) {
            print(`end of ${this.text}`);
        }
    }
}

// The next one is the first part, and the part behind it has a hook.
@reference
class First {
    next: First | null;
    mark: Mark;
    constructor(n: int32, next: owned<First | null>) {
        this.next = move(next);
        this.mark = new Mark(n);
    }
}

class Many {
    rows: Many[];
    constructor() {
        this.rows = [];
    }
}

class Named {
    rows: Map<int32, Named>;
    constructor() {
        this.rows = new Map<int32, Named>();
    }
}

class Leaf {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
    @drop end(this: mut<Leaf>): void {
        print(`leaf ${this.n}`);
    }
}
@reference
class Pair {
    left: Leaf | Pair;
    right: Leaf | null;
    constructor(left: owned<Leaf | Pair>, right: owned<Leaf | null>) {
        this.left = move(left);
        this.right = move(right);
    }
}

interface Sized {
    size(): int32;
}
class Zero implements Sized {
    n: int32;
    constructor() {
        this.n = 0;
    }
    size(): int32 {
        return this.n;
    }
    @drop end(this: mut<Zero>): void {
        print("end of zero");
    }
}
class Wrapped implements Sized {
    inner: Sized;
    constructor(inner: owned<Sized>) {
        this.inner = move(inner);
    }
    size(): int32 {
        return 1;
    }
}

class Owned {
    n: int32;
    next: Rc<Owned> | null;
    constructor(n: int32, next: owned<Rc<Owned> | null>) {
        this.n = n;
        this.next = move(next);
    }
    @drop end(this: mut<Owned>): void {
        if (this.n % 500 === 0) {
            print(`end of owner ${this.n}`);
        }
    }
}

function wrap(inner: owned<() => int32>): () => int32 {
    return move(() => {
        const known: borrow<() => int32> = inner;
        return 1;
    });
}

function chains(): void {
    let last: Last | null = null;
    for (let i: int32 = 0; i < depth; i += 1) {
        last = new Last(i, move(last));
    }
    print(`last ${last === null ? 0 : last.n}`);
    let first: First | null = null;
    for (let i: int32 = 0; i < depth; i += 1) {
        first = new First(i, move(first));
    }
    print(`first ${first === null ? 0 : first.mark.n}`);
}

function collections(): void {
    let many = new Many();
    let named = new Named();
    for (let i: int32 = 0; i < depth; i += 1) {
        let outer = new Many();
        outer.rows.push(move(many));
        many = move(outer);
    }
    for (let i: int32 = 0; i < nested; i += 1) {
        let other = new Named();
        other.rows.set(i, move(named));
        named = move(other);
    }
    print(`${many.rows.len()} ${named.rows.len()}`);
}

function unions(): void {
    let all: Leaf | Pair = new Leaf(1);
    for (let i: int32 = 0; i < depth; i += 1) {
        all = new Pair(move(all), i === 7 ? new Leaf(7) : null);
    }
    print("pairs");
}

function hidden(): void {
    let value: Sized = new Zero();
    let call: () => int32 = () => 0;
    for (let i: int32 = 0; i < depth; i += 1) {
        value = new Wrapped(move(value));
        call = wrap(move(call));
    }
    print(`${value.size()} ${call()}`);
}

function owners(): void {
    let owner = new Rc<Owned>(new Owned(0, null));
    for (let i: int32 = 1; i < nested; i += 1) {
        owner = new Rc<Owned>(new Owned(i, move(owner)));
    }
    const other = owner.clone();
    print("two owners");
}

export function main(): void {
    chains();
    collections();
    unions();
    hidden();
    owners();
    print("done");
}
