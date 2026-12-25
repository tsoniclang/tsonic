// Part 12. No answer is obtained by executing source or by inspecting a checked program.
import assert from "node:assert/strict";
import { runSet } from "./run.mjs";

const places = ["if", "switch", "loop", "try", "await", "yield", "task", "thread"];
const holders = ["borrowing", "owning", "loan", "owner", "interface", "guard"];

// Calculation. The path determines which occurrences are made. Closing an iterator leaves out the
// resumption and may skip the use of an object that was already made.
function expected(holder, place, choice) {
    const canStay = ["owning", "owner", "interface"].includes(holder);
    const occurrence = i => [10 + i, 20 + i, 30 + i, 40 + i];
    const ordinary = ids => ({ gives: ids.reduce((s, i) => s + i, 0), log: ids.flatMap(occurrence) });
    switch (place) {
        case "if":
        case "switch": return ordinary([choice + 1]);
        case "loop": return ordinary(choice === 0 ? [1] : [1, 2]);
        case "try": return ordinary(choice === 0 ? [1, 3] : [1, 2, 3]);
        case "task": return choice === 0 ? { gives: 1, log: [8, ...occurrence(1)] } : { log: [7] };
        case "thread": return ordinary([choice]);
        case "yield":
        case "await": {
            if (place === "yield" && choice === 1) return { gives: [8], log: canStay ? [11, 31, 41] : occurrence(1) };
            const sum = canStay ? 1 : 3;
            const log = canStay ? [11, 8, 21, 31, 41] : [...occurrence(1), 8, ...occurrence(2)];
            return { gives: place === "yield" ? [8, sum] : sum, log };
        }
        default: throw new Error(place);
    }
}

function observations(holder, place) {
    const calls = [{ call: "events", gives: [] }];
    for (const choice of place === "await" ? [0] : place === "thread" ? [4, 7] : [0, 1]) {
        const { log, ...value } = expected(holder, place, choice);
        const args = place === "task" || place === "await" ? [] : [choice];
        calls.push({ call: place === "task" && choice === 1 ? "cancel" : "run", with: args, ...value });
        calls.push({ call: "events", gives: log });
    }
    return calls;
}

const common = `import { record as note, notes } from "./boundary";
interface Seen { read(): int32; }
class Item implements Seen {
    n: int32;
    constructor(n: int32) { this.n = n; }
    read(): int32 { return this.n; }
    @drop end(this: mut<Item>): void { note(30 + this.n); }
}
export function events(): int32[] { return notes(); }`;

const transfer = `function give<T extends Sendable>(input: owned<T>): T { return move(input); }`;

// A direct use of a loan here would demand the capability of the referent. Keep the loan in a field instead.
const forbidden = {
    borrowing: "const item = new Item(1); const held = (): int32 => item.n;",
    owning: "const item = new Item(1); const held = move((): int32 => item.n);",
    loan: "const item = new Item(1); const held = new View(item);",
    interface: "const held: Seen = new Item(1);",
    guard: "const gate = new Mutex<int32>(1); using held = gate.lock();",
};

function sent(holder) {
    const view = holder === "loan" ? "class View { item: borrow<Item, x>; constructor(x: Item) { this.item = x; } }" : "";
    return `${view}
function requireSend<T extends Sendable>(input: T): void {}
export function run(): void { ${forbidden[holder]} requireSend(held); }`;
}

function stage(holder, id, cut = "", exit = "", send = false) {
    const owner = send ? "give(new Item(choice))" : "new Item(" + id + ")";
    const body = fragments[holder].replaceAll("OWNER", owner).replaceAll("ID", id).replace("CUT", cut);
    const check = holder === "guard" ? "using again = gate.lock(); note(30 + again.value);" : "";
    return `try {
    ${body}
    ${exit}
} finally { ${check} note(40 + ${id}); }`;
}

function program(holder, place, wrong) {
    const setup = "let total: int32 = 0;" + (holder === "guard" ? " const gate = new Mutex<int32>(0);" : "");
    const one = stage(holder, "1"), two = stage(holder, "2");
    const sync = body => `export function run(choice: int32): int32 { ${setup} ${body} return total; }`;
    switch (place) {
        case "if":
        case "switch":
            return sync(fragments[place].replace("FIRST", one).replace("SECOND", two));
        case "loop":
            return sync(`let round: int32 = 0;
while (round < 3) {
    round += 1;
    ${stage(holder, "round", "", "if (choice === 0 || round === 2) break; continue;")}
}`);
        case "try":
            return sync(`try { ${stage(holder, "1", "", 'if (choice !== 0) throw new Error("step");')} }
catch { ${two} } finally { ${stage(holder, "3")} }`);
        case "yield":
        case "await": {
            const split = !wrong && ["borrowing", "loan", "guard"].includes(holder);
            const wait = (place === "await" ? "await later();" : "yield 8;") + " note(8);";
            const body = split ? one + "\n" + wait + "\n" + two : stage(holder, "1", wait);
            if (place === "await") return `export async function run(): Task<int32> { ${setup} ${body} return total; }`;
            return `function* stream(): Sequence<int32> { ${setup} ${body} yield total; }
export function run(choice: int32): int32[] {
    let values: int32[] = [];
    for (const n of stream()) { values.add(n); if (choice === 1) break; }
    return move(values);
}`;
        }
        case "task":
            return `export async function run(): Task<int32> { await later(); note(8); ${setup} ${one} return total; }
export function cancel(): void { const pending = run(); note(7); }`;
        case "thread":
            if (wrong) return sent(holder);
            return transfer + "\n" + sync(holder === "owner" ? stage(holder, "choice", "", "", true)
                : "const received = give(choice); " + stage(holder, "received"));
        default: throw new Error(place);
    }
}

export function combinations(thread) {
    const rows = [];
    for (const place of places) {
        if (thread !== (place === "thread")) continue;
        for (const holder of holders) {
            const name = holder + " / " + place, turn = place === "await" || place === "task";
            const prefix = (turn ? 'import { later } from "./turn";\n' : "") + common + "\n";
            const make = wrong => ({ source: prefix + program(holder, place, wrong), boundary: true, turn });
            rows.push({ name, ...make(false), calls: observations(holder, place) });
            const crosses = (place === "await" || place === "yield") && ["borrowing", "loan", "guard"].includes(holder);
            if (crosses || (thread && holder !== "owner")) {
                const code = crosses ? "SUSPEND03" : holder === "guard" ? "LOCK01" : "BOUND01";
                rows.push({ name: name + " / forbidden", ...make(true), refused: crosses && holder === "guard" ? [code, code] : [code] });
            }
        }
    }
    return rows;
}

export async function compareCombinations(compiler, thread, options) {
    const { counts } = await runSet(compiler, combinations(thread), options);
    assert.equal(counts.programs - counts.refused, thread ? 6 : 42);
    assert.equal(counts.refused, thread ? 5 : 6);
    return counts;
}

// The binding and read vary together. The point of observation is identical for every holder.
const keep = (bind, read) => `${bind}
    note(10 + ID);
    CUT
    const value = ${read};
    note(20 + value);
    total += value;`;

const fragments = {
    if: "if (choice === 0) { FIRST } else { SECOND }",
    switch: "switch (choice) { case 0: FIRST default: SECOND }",
    loan: keep("const item = new Item(ID); const held: borrow<Item> = item;", "held.n"),
    owner: keep("const held = OWNER;", "held.n"),
    borrowing: keep("const item = new Item(ID); const held = (): int32 => item.n;", "held()"),
    guard: keep("using held = gate.lock(); held.value = ID;", "held.value"),
    interface: keep("const held: Seen = new Item(ID);", "held.read()"),
    owning: keep("const item = new Item(ID); const held = move((): int32 => item.n);", "held()"),
};
