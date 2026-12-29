// Source for the generated programs. The enclosing program supplies the ordinary lang: imports.
// A second place may read the same payload. Its loan ends before the owner releases that payload.
export const owner = `class Owner<T> {
    private readonly item: T;
    constructor(item: owned<T>) { this.item = move(item); }
    share(): borrow<T, this> { return this.item; }
}`;

// The mutable loan belongs to this scope, including its final action.
export const guard = `class Guard<T> implements MustNotSuspend {
    value: mut<T, value>;
    constructor(value: mut<T>) { this.value = value; }
    @drop close(this: mut<Guard<T>>): void {}
}`;

// The list keeps the insertion order. Replacing a position leaves that order intact.
export const items = `class Items<T> {
    values: T[];
    constructor() { this.values = []; }
    push(this: mut<Items<T>>, item: owned<T>): void { this.values.push(move(item)); }
    set(this: mut<Items<T>>, i: uint32, item: owned<T>): void { this.values[i] = move(item); }
    remove(this: mut<Items<T>>, i: uint32): T { return this.values.remove(i); }
    clear(this: mut<Items<T>>): void { this.values.clear(); }
}`;

export const releaseOrder = values => values.toReversed();

const language = `import { Clone, Copy, MustNotSuspend, Send } from "lang:capabilities";
import { reference, drop, finish } from "lang:classes";
import { Sequence } from "lang:sequences";
import { comptime } from "lang:comptime";
import { replace } from "lang:storage";
import { operators } from "lang:arithmetic";`;

// A log lives at the entry. A stored view clones only its read grant.
// The programs update counters on one thread, so a relaxed operation suffices.
export function counterLog(type = "int32", fields = ["n"]) {
    const declarations = fields.map(name => `readonly ${name}: Word<${type}>;`);
    const setup = fields.map(name => `this.${name} = init<${type}>(0);`);
    return `import { Word, init, load, store } from "lang:atomic";
${language}
@reference class Log {
    ${declarations.join("\n    ")}
    constructor() { ${setup.join(" ")} }
}
class Logs implements Clone {
    readonly value: borrow<Log, value>;
    constructor(value: Log) { this.value = value; }
}
function countOf(counter: Word<${type}>): ${type} { return load<${type}, 0>(counter); }
function recordCount(counter: Word<${type}>, n: ${type}): void { store<${type}, 0>(counter, n); }`;
}

export const startLog = (name = "log") => `const counters = new Log(); const ${name} = new Logs(counters);`;

// Owners entering unrelated storage keep a number, never a loan of the observer.
const events = `import { record, notes } from "./boundary";`;
export const numbered = `${counterLog()}
${events}
function fresh(log: Logs): int32 {
    const id = countOf(log.value.n) + 1;
    recordCount(log.value.n, id);
    record(0 - id);
    return id;
}
function released(): int32 {
    const entries = notes();
    let made: int32 = 0;
    let total: int32 = 0;
    for (const event of entries) {
        if (event < 0) made += 1;
        else total += 1;
    }
    if (made !== total) return -1;
    for (let id: int32 = 1; id <= made; id += 1) {
        let created = false;
        let ended = false;
        for (const event of entries) {
            if (event === 0 - id) {
                if (created) return -1;
                created = true;
            }
            if (event === id) {
                if (!created || ended) return -1;
                ended = true;
            }
        }
        if (!ended) return -1;
    }
    return made;
}`;

export const trace = `${language}
${events}
function history(): string {
    const entries = notes();
    let text = "";
    for (const event of entries) { text = \`\${text}\${event},\`; }
    return text;
}`;
