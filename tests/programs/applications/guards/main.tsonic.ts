import { replace } from "lang:storage";
import { Send } from "lang:capabilities";
import { Arc } from "common:arc";
import { Mutex, MutexGuard } from "common:mutex";
import { print } from "./console.js";

class Box<T> {
    slot: { value: T } | null;
    constructor(value: owned<T>) {
        this.slot = { value: move(value) };
    }
}

function extract<T extends Send>(s: Mutex<Box<T>>): T {
    let guard = s.lock();
    const result = replace(guard.value.slot, null);
    if (result === null) {
        throw new Error("empty");
    }
    const { value } = move(result);
    return move(value);
}

type Result<T> = { slot: { value: T } | null };

function sharedExtract<T extends Send>(owner: Arc<Mutex<Result<T>>>): T {
    let guard = owner.value.lock();
    const old = replace(guard.value.slot, null);
    if (old === null) {
        throw new Error("empty shared slot");
    }
    const { value } = move(old);
    return move(value);
}

function sharedSlot(): void {
    const owner = new Arc<Mutex<Result<int32>>>(new Mutex<Result<int32>>({ slot: { value: 42 } }));
    if (sharedExtract(owner) !== 42) {
        throw new Error("wrong shared result");
    }
    const check = owner.value.lock();
    if (check.value.slot !== null) {
        throw new Error("shared slot still full");
    }
}

class Item {
    run: origins<() => int32, run>;
    constructor(run: owned<() => int32>) {
        this.run = move(run);
    }
}

class Rows {
    items: Item[];
    constructor(item: owned<Item>) {
        this.items = [move(item)];
    }
    take(this: mut<Rows>): origins<Item, this> {
        return this.items.remove(0);
    }
}

class Data {
    rows: Rows;
    constructor(item: owned<Item>) {
        this.rows = new Rows(move(item));
    }
    empty(): boolean {
        return this.rows.items.len() === 0;
    }
}

// Read through the same guard while the returned item still carries its origins.
function consume(guard: mut<MutexGuard<Data>>): int32 {
    const item = guard.value.rows.take();
    if (guard.value.empty()) {
        return item.run();
    }
    return 0;
}

class View {
    n: borrow<int32, n>;
    constructor(n: int32) {
        this.n = n;
    }
}

class Stored<T> {
    rows: origins<T[], initial>;
    constructor(initial: owned<T>) {
        this.rows = [move(initial)];
    }
    remove(this: mut<Stored<T>>): origins<T | null, this> {
        return this.rows.remove(0);
    }
}

function releaseGuard(guard: owned<MutexGuard<Stored<View>>>): void {}

// The removed view borrows n and remains readable after the grant ends.
function removedItem(n: int32): int32 {
    const gate = new Mutex<Stored<View>>(new Stored<View>(new View(n)));
    let guard = gate.lock();
    const item = guard.value.remove();
    if (item === null) {
        throw new Error("missing stored item");
    }
    releaseGuard(move(guard));
    return item.n;
}

function blocked(gate: Mutex<Data>): boolean {
    try {
        const second = gate.lock();
        return false;
    } catch {
        return true;
    }
}

function work(gate: Mutex<Data>): void {
    let guard = gate.lock();
    // The failed acquisition must not release the original grant.
    if (blocked(gate) && blocked(gate)) {
        print(`item ${consume(guard)}`);
    }
    throw new Error("leave");
}

function increment(gate: Mutex<int32>): void {
    let guard = gate.lock();
    guard.value += 1;
}

function scalar(): void {
    const gate = new Mutex<int32>(16);
    increment(gate);
    const next = gate.lock();
    print(`scalar ${next.value}`);
}

export function main(): void {
    sharedSlot();
    if (removedItem(23) !== 23) {
        throw new Error("removed item lost its backing");
    }
    const boxGate = new Mutex<Box<int32>>(new Box<int32>(42));
    print(`extracted ${extract(boxGate)}`);
    try {
        extract(boxGate);
    } catch (e) {
        if (e.message !== "empty") {
            throw move(e);
        }
        let check = boxGate.lock();
        print(check.value.slot === null ? "slot empty" : "slot full");
        check.value.slot = { value: 16 };
        let held: mut<Box<int32>> = check.value;
        held.slot = { value: 17 };
    }
    if (extract(boxGate) !== 17) {
        throw new Error("guarded assignment lost");
    }
    scalar();
    const gate = new Mutex<Data>(new Data(new Item(() => 17)));
    try {
        work(gate);
    } catch {
        // Unwinding releases the guard and preserves the change to the rows.
        const next = gate.lock();
        print(next.value.empty() ? "empty" : "full");
    }
}
