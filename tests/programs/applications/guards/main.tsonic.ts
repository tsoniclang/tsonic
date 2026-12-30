import { Mutex, MutexGuard } from "common:mutex";
import { print } from "./console.js";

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
