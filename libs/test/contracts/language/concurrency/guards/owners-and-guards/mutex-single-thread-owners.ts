import { Arc } from "common:arc";
import { Map } from "common:collections";
import { Mutex } from "common:mutex";
import { join } from "common:text";
class State {
    names: string[];
    ages: Map<string, int32>;
    calls: Arc<(value: int32) => int32>[];
    constructor() { this.names = []; this.ages = new Map<string, int32>(); this.calls = []; }
}
function put(state: Arc<Mutex<State>>, name: string, age: int32): void {
    let guard = state.value.lock();
    guard.value.names.push(name);
    guard.value.ages.set(name, age);
}
export function owners(): string {
    const first = new Arc<Mutex<State>>(new Mutex<State>(new State()));
    const second = first.clone();
    put(first, "a", 1);
    put(second, "b", 2);
    put(first, "a", 3);
    let guard = second.value.lock();
    return `${guard.value.names.join("+")} ${guard.value.ages.len()} ${guard.value.ages.get("a") ?? 0}`;
}
export function called(): int32 {
    const state = new Arc<Mutex<State>>(new Mutex<State>(new State()));
    for (const by of [1, 2, 3]) {
        let guard = state.value.lock();
        guard.value.calls.push(new Arc<(value: int32) => int32>(move(value => value * by)));
    }
    let guard = state.value.lock();
    let sum: int32 = 0;
    for (const call of guard.value.calls) sum += call.value(10);
    return sum;
}
function both(first: Mutex<int32>, second: Mutex<int32>): int32 {
    let a = first.lock();
    let b = second.lock();
    return a.value + b.value;
}
export function twice(): string {
    const number = new Mutex<int32>(4);
    let result = "";
    try { both(number, number); } catch (error) { result = "held"; }
    let guard = number.lock();
    guard.value += 1;
    return `${result} ${guard.value}`;
}
export function thrown(): uint32 {
    const list = new Mutex<string[]>([]);
    try {
        let guard = list.lock();
        guard.value.push("kept");
        throw new Error("stop");
    } catch (error) {}
    let guard = list.lock();
    return guard.value.len();
}
class Listeners {
    rows: Map<int32, Arc<() => void>>;
    next: int32;
    constructor() { this.rows = new Map<int32, Arc<() => void>>(); this.next = 0; }
}
function emit(all: Arc<Mutex<Listeners>>): void {
    let now: Arc<() => void>[] = [];
    {
        let guard = all.value.lock();
        for (const row of guard.value.rows) now.push(row.value.clone());
    }
    for (const listener of now) listener.value();
}
function listen(all: Arc<Mutex<Listeners>>, seen: Arc<Mutex<string[]>>, name: string, once: boolean): void {
    const id = next(all);
    const own = all.downgrade();
    const log = seen.clone();
    const run = move(() => {
        { let guard = log.value.lock(); guard.value.push(name); }
        const live = own.upgrade();
        if (live !== null && once) { let guard = live.value.lock(); guard.value.rows.remove(id); }
    });
    let guard = all.value.lock();
    guard.value.rows.set(id, new Arc<() => void>(move(run)));
}
function next(all: Arc<Mutex<Listeners>>): int32 {
    let guard = all.value.lock();
    guard.value.next += 1;
    return guard.value.next;
}
export function listeners(): string {
    const all = new Arc<Mutex<Listeners>>(new Mutex<Listeners>(new Listeners()));
    const seen = new Arc<Mutex<string[]>>(new Mutex<string[]>([]));
    listen(all, seen, "a", true);
    listen(all, seen, "b", false);
    emit(all);
    emit(all);
    let guard = seen.value.lock();
    return guard.value.join("");
}