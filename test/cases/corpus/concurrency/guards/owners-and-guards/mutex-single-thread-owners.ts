class State {
    names: string[];
    ages: Map<string, int32>;
    calls: Shared<(value: int32) => int32>[];
    constructor() { this.names = []; this.ages = new Map<string, int32>(); this.calls = []; }
}
function put(state: Shared<Mutex<State>>, name: string, age: int32): void {
    using guard = state.value.lock();
    guard.value.names.push(name);
    guard.value.ages.set(name, age);
}
export function owners(): string {
    const first = new Shared<Mutex<State>>(new Mutex<State>(new State()));
    const second = copy(first);
    put(first, "a", 1);
    put(second, "b", 2);
    put(first, "a", 3);
    using guard = second.value.lock();
    return `${guard.value.names.join("+")} ${guard.value.ages.len()} ${guard.value.ages.get("a") ?? 0}`;
}
export function called(): int32 {
    const state = new Shared<Mutex<State>>(new Mutex<State>(new State()));
    for (const by of [1, 2, 3]) {
        using guard = state.value.lock();
        guard.value.calls.push(new Shared<(value: int32) => int32>(move(value => value * by)));
    }
    using guard = state.value.lock();
    let sum: int32 = 0;
    for (const call of guard.value.calls) sum += call.value(10);
    return sum;
}
function both(first: Mutex<int32>, second: Mutex<int32>): int32 {
    using a = first.lock();
    using b = second.lock();
    return a.value + b.value;
}
export function twice(): string {
    const number = new Mutex<int32>(4);
    let result = "";
    try { both(number, number); } catch (error) { result = "held"; }
    using guard = number.lock();
    guard.value += 1;
    return `${result} ${guard.value}`;
}
export function thrown(): uint32 {
    const list = new Mutex<string[]>([]);
    try {
        using guard = list.lock();
        guard.value.push("kept");
        throw new Error("stop");
    } catch (error) {}
    using guard = list.lock();
    return guard.value.len();
}
class Listeners {
    rows: Map<int32, Shared<() => void>>;
    next: int32;
    constructor() { this.rows = new Map<int32, Shared<() => void>>(); this.next = 0; }
}
function emit(all: Shared<Mutex<Listeners>>): void {
    let now: Shared<() => void>[] = [];
    {
        using guard = all.value.lock();
        for (const row of guard.value.rows) now.push(copy(row.value));
    }
    for (const listener of now) listener.value();
}
function listen(all: Shared<Mutex<Listeners>>, seen: Shared<Mutex<string[]>>, name: string, once: boolean): void {
    const id = next(all);
    const own = all.weak();
    const log = copy(seen);
    const run = move(() => {
        { using guard = log.value.lock(); guard.value.push(name); }
        const live = own.upgrade();
        if (live !== null && once) { using guard = live.value.lock(); guard.value.rows.remove(id); }
    });
    using guard = all.value.lock();
    guard.value.rows.set(id, new Shared<() => void>(move(run)));
}
function next(all: Shared<Mutex<Listeners>>): int32 {
    using guard = all.value.lock();
    guard.value.next += 1;
    return guard.value.next;
}
export function listeners(): string {
    const all = new Shared<Mutex<Listeners>>(new Mutex<Listeners>(new Listeners()));
    const seen = new Shared<Mutex<string[]>>(new Mutex<string[]>([]));
    listen(all, seen, "a", true);
    listen(all, seen, "b", false);
    emit(all);
    emit(all);
    using guard = seen.value.lock();
    return guard.value.join("");
}