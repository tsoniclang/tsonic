import { guard } from "../../support/owners.mjs";
// Part 12. No answer is obtained by executing source or by inspecting a checked program.
import assert from "node:assert/strict";
import { runSet } from "./run.mjs";

const places = ["if", "switch", "loop", "try", "await", "yield", "task", "thread"];
const holders = ["borrowing", "owning", "loan", "owner", "interface", "guard"];

// Calculation. The path determines which occurrences are made. Closing an iterator leaves out the
// resumption and may skip the use of an object that was already made.
function expected(place, choice, split) {
    const occurrence = i => [10 + i, 20 + i, 30 + i, 40 + i];
    const ordinary = ids => ({ gives: ids.reduce((s, i) => s + i, 0), log: ids.flatMap(occurrence) });
    switch (place) {
        case "if":
        case "switch":
            return ordinary([choice + 1]);
        case "loop":
            return ordinary(choice === 0 ? [1] : [1, 2]);
        case "try":
            return ordinary(choice === 0 ? [1, 3] : [1, 2, 3]);
        case "task":
            return { gives: 1, log: [8, ...occurrence(1)] };
        case "thread":
            return ordinary([choice]);
        case "yield":
        case "await": {
            if (place === "yield" && choice === 1) {
                return { gives: [8], log: split ? occurrence(1) : [11, 31, 41] };
            }
            const sum = split ? 3 : 1;
            const log = split ? [...occurrence(1), 8, ...occurrence(2)] : [11, 8, 21, 31, 41];
            return { gives: place === "yield" ? [8, sum] : sum, log };
        }
        default:
            throw new Error(place);
    }
}

function observations(place, split) {
    const calls = [{ call: "events", gives: [] }];
    const waits = place === "task" || place === "await";
    for (const choice of waits ? [0] : place === "thread" ? [4, 7] : [0, 1]) {
        const { log, ...value } = expected(place, choice, split);
        const args = waits ? [] : [choice];
        calls.push({ call: "run", with: args, ...value });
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

const transfer = `function give<T extends Send>(input: owned<T>): T { return move(input); }`;

// A direct use of a loan here would demand the capability of the referent. Keep the loan in a field instead.
const forbidden = {
    borrowing: "const item = new Item(1); const held = (): int32 => item.n;",
    owning: "const item = new Item(1); const held = move((): int32 => item.read());",
    loan: "const item = new Item(1); const held = new View(item);",
    interface: "const held: Seen = new Item(1);",
    guard: "let gate: int32 = 1; let held = new Guard<int32>(gate);",
};

function sent(holder) {
    const view =
        holder === "loan" ? "class View { item: borrow<Item, x>; constructor(x: Item) { this.item = x; } }" : "";
    return `${view}
function requireSend<T extends Send>(input: T): void {}
export function run(): void { ${forbidden[holder]} requireSend(held); }`;
}

function stage(holder, id, cut = "", exit = "", send = false) {
    const owner = send ? "give(new Item(choice))" : "new Item(" + id + ")";
    const body = fragments[holder].replaceAll("OWNER", owner).replaceAll("ID", id).replace("CUT", cut);
    const check = holder === "guard" ? "const again = new Guard<int32>(gate); note(30 + again.value);" : "";
    return `try {
    ${body}
    ${exit}
} finally { ${check} note(40 + ${id}); }`;
}

function program(holder, place, split) {
    const setup = "let total: int32 = 0;" + (holder === "guard" ? " let gate: int32 = 0;" : "");
    const one = stage(holder, "1"),
        two = stage(holder, "2");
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
            const wait = (place === "await" ? "await later();" : "yield 8;") + " note(8);";
            const body = split ? one + "\n" + wait + "\n" + two : stage(holder, "1", wait);
            if (place === "await") {
                return `export async function run(): Task<int32> { ${setup} ${body} return total; }`;
            }
            return `function* stream(): Sequence<int32> { ${setup} ${body} yield total; }
export function run(choice: int32): int32[] {
    let values: int32[] = [];
    for (const n of stream()) { values.push(n); if (choice === 1) break; }
    return move(values);
}`;
        }
        case "task":
            return `export async function run(): Task<int32> { await later(); note(8); ${setup} ${one} return total; }`;
        case "thread":
            return (
                transfer +
                "\n" +
                sync(
                    holder === "owner"
                        ? stage(holder, "choice", "", "", true)
                        : "const received = give(choice); " + stage(holder, "received"),
                )
            );
        default:
            throw new Error(place);
    }
}

export function combinations(thread) {
    const rows = [];
    for (const place of places) {
        if (thread !== (place === "thread")) {
            continue;
        }
        for (const holder of holders) {
            const name = holder + " / " + place,
                turn = place === "await" || place === "task";
            const prefix =
                (turn ? 'import { later } from "./turn";\n' : "") +
                common +
                "\n" +
                (holder === "guard" ? guard + "\n" : "");
            const pause = place === "await" || place === "yield";
            const borrowed = holder === "borrowing" || holder === "loan";
            const stageCase = split => ({
                source: prefix + program(holder, place, split),
                boundary: true,
                turn,
            });
            if (pause && (borrowed || holder === "guard")) {
                rows.push({ name: name + " / separate", ...stageCase(true), calls: observations(place, true) });
            }
            if (pause && holder === "guard") {
                rows.push({ name: name + " / forbidden", ...stageCase(false), refused: ["SUSPEND03"] });
            } else {
                rows.push({ name, ...stageCase(false), calls: observations(place, false) });
            }
            if (place === "await" && borrowed) {
                const bind =
                    holder === "loan" ? "const held: borrow<Item> = item;" : "const held = (): int32 => item.n;";
                const use = holder === "loan" ? "held.n" : "held()";
                const body = `export async function run(item: Item): Task<int32> { ${bind} await later(); return ${use}; }`;
                rows.push({
                    name: name + " / caller",
                    source: prefix + body,
                    boundary: true,
                    turn,
                    refused: ["SUSPEND03"],
                });
            }
            if (thread && holder !== "owner") {
                rows.push({
                    name: name + " / forbidden",
                    source: prefix + sent(holder),
                    boundary: true,
                    turn,
                    refused: ["SEND01"],
                });
            }
        }
    }
    return rows;
}

export async function compareCombinations(compiler, thread, options) {
    const { counts } = await runSet(compiler, combinations(thread), options);
    assert.equal(counts.programs - counts.refused, thread ? 6 : 46);
    assert.equal(counts.refused, thread ? 5 : 4);
    return counts;
}

// Only the targets with immediate task close can observe these ends before run returns.
export async function compareImmediateClear(compiler, options) {
    const source = `import { record as note, notes } from "./boundary";
import { later } from "./turn";
async function pending(n: owned<int32>): Task<void> {
    try { await later(); }
    finally {
        note(n);
        if (n === 3) throw new Error("first");
        if (n === 2) throw new Error("last");
    }
}
export function run(): int32[] {
    let xs: Task<void>[] = [pending(1), pending(2), pending(3)];
    try { xs.clear(); }
    catch (e) { if (xs.len() === 0 && e.message === "last") note(9); }
    xs.clear();
    return notes();
}`;
    const calls = [{ call: "run", gives: [3, 2, 1, 9] }];
    const sample = { name: "clear pending tasks", source, calls, boundary: true, turn: true };
    const { counts } = await runSet(compiler, [sample], options);
    return counts;
}

// Stored tasks differ from background calls. Let the first two tasks finish
// before the handle leaves scope. Close the third before its first resumption.
export async function compareStoredTasks(compiler, options) {
    const later = 'import { later } from "./turn";';
    const pending = `async function pending(): Task<void> {
    try { await later(); }
    finally { throw new Error("close"); }
}`;
    const completed = `export async function run(): Task<string> {
    try { const handle = make(); await later(); await later(); }
    catch (error) { return error.message; }
    return "done";
}`;
    const programs = [
        {
            name: "stored execution error",
            source: `${later}
async function make(): Task<int32> { throw new Error("execution"); }
${completed}`,
            turn: true,
            calls: [{ call: "run", gives: "done" }],
        },
        {
            name: "release unread task result",
            source: `${later}
${pending}
class Item {
    constructor() {}
    @drop end(this: mut<Item>): void { const handle = pending(); }
}
async function make(): Task<Item> { return new Item(); }
${completed}`,
            turn: true,
            calls: [{ call: "run", gives: "close" }],
        },
        {
            name: "close pending task",
            source: `${later}
${pending}
export function run(): string {
    try { const handle = pending(); }
    catch (error) { return error.message; }
    return "done";
}`,
            turn: true,
            calls: [{ call: "run", gives: "close" }],
        },
    ];
    const { counts } = await runSet(compiler, programs, options);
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
    guard: keep("let held = new Guard<int32>(gate); held.value = ID;", "held.value"),
    interface: keep("const held: Seen = new Item(ID);", "held.read()"),
    owning: keep("const item = new Item(ID); const held = move((): int32 => item.read());", "held()"),
};
