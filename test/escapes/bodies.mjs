// Random bodies of nested `try`, `catch`, `finally`, loops and branches, with values whose release fails, calls that fail, and results
// that nobody gets. `trace` in bodies-model.mjs says what each one does, so nothing has to be written down about what is right.
import { trace } from "./bodies-model.mjs";

const head = `async function none(): Task<void> {}
async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function mark(log: Shared<Log>, d: int32): void { log.value.n.store((log.value.n.load() * 31 + d) % 1000003); }
class K { log: Shared<Log>; d: int32; constructor(log: Shared<Log>, d: int32) { this.log = copy(log); this.d = d; }
    @drop end(this: mut<K>): void { mark(this.log, this.d); } }
class B { log: Shared<Log>; d: int32; constructor(log: Shared<Log>, d: int32) { this.log = copy(log); this.d = d; }
    @drop end(this: mut<B>): void { mark(this.log, this.d); const t = start(); } }
class E { @drop end(this: mut<E>): void {} }
function boom(log: Shared<Log>, d: int32): void { mark(log, d); throw new Error("b"); }
function maybe(log: Shared<Log>, c: boolean, d: int32): void { mark(log, d); if (c) throw new Error("m"); }
`;

// plain: jumps out of a finalizer are left out. jump: they are there. failing: the release of a result can fail too.
// task: the function waits. sequence: it gives numbers, and the loop around it can stop before the end.
export const modes = ["plain", "jump", "failing", "task", "sequence"];

const leaves = ["return", "throw", "break", "continue"];
const kinds = ["own", "own", "task", "failing", "mark", "boom", "maybe", "empty", "return", "return", "throw", "store", "break", "continue", "replaced"];

class Writer {
    constructor(seed, mode) {
        this.at = seed * 7919 + 13;
        this.mode = mode;
    }
    pick(n) {
        this.at = (Math.imul(this.at, 1103515245) + 12345) >>> 0;
        return (this.at >>> 9) % n;
    }
    body() {
        this.next = 0;
        this.flags = 0;
        this.left = 14;
        const body = this.block(3, false, false);
        if (!["return", "throw"].includes(body.at(-1)[0])) body.push(["return", this.number(), false]);
        return body;
    }
    number() { return ++this.next; }
    simple(looping, last) {
        const kind = kinds[this.pick(kinds.length)];
        if ((kind === "break" || kind === "continue") && !looping) return ["mark", this.number()];
        if (kind === "maybe" || kind === "store") return [kind, this.number(), this.flags++];
        if (kind === "return") return ["return", this.number(), this.mode === "failing" && this.pick(3) === 0];
        // A finalizer cannot wait, because it can run while the body is closed.
        if (kind === "empty" && this.mode === "task" && last) return ["mark", this.number()];
        if (kind === "mark" && this.mode === "sequence" && !last) return ["yield", this.number()];
        return [kind, this.number()];
    }
    block(depth, looping, last) {
        const out = [], length = 1 + this.pick(3);
        for (let i = 0; i < length && this.left > 0; i += 1) {
            this.left -= 1;
            const step = this.step(depth, looping, last);
            out.push(step);
            if (leaves.includes(step[0])) break;
        }
        return out;
    }
    step(depth, looping, last) {
        const kind = this.pick(11);
        if (depth === 0 || kind > 8) return this.simple(looping, last);
        if (kind === 8) return this.waiting(depth, looping, last);
        if (kind < 5) {
            const form = this.pick(3), body = this.block(depth - 1, looping, last);
            const handler = form === 1 ? null : this.block(depth - 1, looping, last);
            return ["try", body, handler, form === 0 ? null : this.block(depth - 1, looping && this.mode === "jump", true)];
        }
        if (kind === 5) return ["if", this.flags++, this.block(depth - 1, looping, last), this.pick(2) ? this.block(depth - 1, looping, last) : null];
        return kind === 6 ? ["loop", this.block(depth - 1, true, last)] : ["block", this.block(depth - 1, looping, last)];
    }
    // A result waits for a finalizer that can fail, or stands in it, and the release after that fails.
    waiting(depth, looping, last) {
        const inner = depth > 1 ? this.block(depth - 2, looping, last).filter(step => !leaves.includes(step[0])) : [];
        const back = () => ["return", this.number(), this.mode === "failing" && this.pick(3) === 0];
        const task = () => ["task", this.number()], calls = () => [this.simple(false, true), ["maybe", this.number(), this.flags++]];
        // A finalizer cannot wait.
        if (!last && this.pick(3) === 0) return ["try", [...inner, ["empty", this.number()]], null, [...calls().filter(step => !leaves.includes(step[0])), task(), back()]];
        const body = [...inner, back()];
        return ["block", [task(), ["try", body, null, calls().reverse()]]];
    }
}

// The text of a block.
function written(body, mode) {
    let loops = 0;
    const steps = {
        own: d => `const k${d} = new K(log, ${d});`,
        failing: d => `const k${d} = new B(log, ${d});`,
        replaced: d => `let k${d} = new K(log, ${d}); k${d} = new K(log, ${d + 500});`,
        task: d => `const k${d} = start();`,
        empty: d => mode === "task" ? "await none();" : `const k${d} = new E();`,
        mark: d => `mark(log, ${d});`,
        yield: d => `yield ${d};`,
        boom: d => `boom(log, ${d});`,
        maybe: (d, flag) => `maybe(log, c${flag}, ${d});`,
        store: (d, flag) => `if (c${flag}) v = new K(log, ${d});`,
        return: (d, fails) => mode === "sequence" ? "return;" : `return new ${fails ? "B" : "K"}(log, ${d});`,
        throw: d => `throw new Error("t${d}");`,
        break: () => "break;",
        continue: () => "continue;",
        try: (inner, handler, finalizer) => `try ${block(inner)}${handler ? ` catch ${block(handler)}` : ""}${finalizer ? ` finally ${block(finalizer)}` : ""}`,
        if: (flag, yes, no) => `if (c${flag}) ${block(yes)}${no ? ` else ${block(no)}` : ""}`,
        loop: inner => { const i = `i${loops++}`; return `for (let ${i} = 0; ${i} < 2; ${i} += 1) ${block(inner)}`; },
        block: inner => block(inner),
    };
    const lines = part => part.map(([kind, ...rest]) => steps[kind](...rest)).join(" ");
    const block = part => `{ ${lines(part)} }`;
    return lines(body);
}

function source(body, flags, mode) {
    const each = text => Array.from({ length: flags }, (_, i) => `, ${text(i)}`).join("");
    const inputs = each(i => `c${i}: ${mode === "plain" ? "boolean" : "owned<boolean>"}`), names = each(i => `c${i}`), bits = each(i => `((way >> ${i}) & 1) === 1`);
    const text = `let v: K | null = null; ${written(body, mode)}`, result = mode === "failing" ? "K | B" : "K";
    const around = call => `{ const log = new Shared<Log>(new Log()); try { const x = new K(log, 77); ${call} mark(log, 88); } catch { mark(log, 99); } return log.value.n.load(); }`;
    if (mode === "sequence") {
        const loop = `let left = 1 + ((way >> ${flags}) & 3); for (const item of f(copy(log)${bits})) { mark(log, 600 + item); left -= 1; if (left === 0) break; }`;
        return `${head}function* f(log: owned<Shared<Log>>${inputs}): Sequence<int32> { ${text} }\nexport function run(way: int32): int32 ${around(loop)}`;
    }
    if (mode === "task") return `${head}async function f(log: owned<Shared<Log>>${inputs}): Task<${result}> { ${text} }
async function g(log: owned<Shared<Log>>${inputs}): Task<${result}> { return await f(copy(log)${names}); }
export async function run(way: int32): Task<int32> ${around(`const k = await g(copy(log)${bits});`)}`;
    return `${head}function f(log: Shared<Log>${inputs}): ${result} { ${text} }
function g(log: Shared<Log>${inputs}): ${result} { return f(log${names}); }
export function run(way: int32): int32 ${around(`const k = g(log${bits});`)}`;
}

export function* programs(count, mode = "plain", seed = 1) {
    const writer = new Writer(seed, mode);
    for (let made = 0; made < count;) {
        const body = writer.body(), all = JSON.stringify(body);
        if (writer.flags > 5 || !/"task"|"failing"/.test(all) || !/"try"/.test(all)) continue;
        made += 1;
        const flags = writer.flags, ways = 1 << (mode === "sequence" ? flags + 2 : flags);
        const wanted = Array.from({ length: ways }, (_, way) => trace(body, way, flags, mode).reduce((sum, d) => (sum * 31 + d) % 1000003, 0));
        yield { name: `${mode} ${made}`, source: source(body, flags, mode), body, wanted };
    }
}
