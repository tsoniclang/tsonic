import assert from "node:assert/strict";
import { test } from "node:test";
import { random, run } from "../../program/source.mjs";
import { quiet } from "../../support/foreign.mjs";

const header = `
    declare function note(n:int32):void;
    declare function make(n:int32):Job;
    type Job = Sequence<int32>;
    class Part {
        number:int32;
        constructor(n:int32){this.number=n;}
        @drop end(this:mut<Part>):void {note(this.number);}
    }
    export function discard(p:owned<Part>):void {}
    async function gate(n:owned<int32>):Task<int32> {return checked(n + 2147483647);}
`;
const rules = { note: { ...quiet, inputs: [{}] }, make: { ...quiet, inputs: [{}] } };
const provided = `
    export const trace = [];
    let broken;
    export function begin(fail) { trace.length = 0; broken = fail; }
    export function note(n) { trace.push(n); }
    export function make(n) {
        return { return() { note(n); if (broken) throw new Error("closing " + n); } };
    }
`;
const input = { p: 100, q: 101, a: 200, r: 103, b: 204 };
const variables = Object.entries(input).map(([name, n]) => ({ name, type: n < 200 ? "Part" : "Job" }));
const bits = ["i", "j", "k", "l"];

// Generate source and a small tree for a separate interpreter. Never compute an exit list.
class Scopes {
    constructor(seed, form) {
        const numbers = random(seed);
        this.pick = n => numbers.next().value % n;
        this.form = form;
        this.tick = 0;
        this.steps = [this.note(), ...this.block(3, false, [...variables])];
        const params = [...bits.map(n => n + ":owned<int32>"), ...variables.map(v => v.name + ":owned<" + v.type + ">")];
        const head = { ordinary: "function", task: "async function", sequence: "function*" }[form];
        const result = { ordinary: "void", task: "Task<void>", sequence: "Job" }[form];
        this.source = "export " + head + " run" + seed + "(" + params + "):" + result + text(this.steps);
    }

    note() {
        const n = ++this.tick;
        return { kind: "note", n, source: "note(" + n + ");" };
    }

    check(wait) {
        const i = this.pick(4), bit = bits[i];
        if (!wait) return { kind: "check", i, source: "checked(" + bit + " + 2147483647);" };
        if (this.form === "sequence") {
            const n = ++this.tick;
            return { kind: "yield", n, source: "yield " + n + ";" };
        }
        const use = this.pick(2) ? "const waited" + ++this.tick + " = " : "";
        return { kind: "check", i, source: use + "await gate(" + bit + ");" };
    }

    // A branch can take an outer owner. Afterwards no code reads that owner again.
    transfer(available, locals) {
        const fresh = "item" + ++this.tick;
        if (!available.length || this.pick(3) === 0) {
            const n = 300 + this.tick;
            const dest = { name: fresh, type: "Job" };
            available.push(dest);
            locals.add(dest);
            return { kind: "acquire", name: fresh, n, source: "let " + fresh + "=make(" + n + ");" };
        }
        const [from] = available.splice(this.pick(available.length), 1);
        const targets = available.filter(v => v.type === from.type && locals.has(v));
        const replace = targets.length > 0 && this.pick(2) === 0;
        const dest = replace ? targets[this.pick(targets.length)] : { name: fresh, type: from.type };
        if (!replace) {
            available.push(dest);
            locals.add(dest);
        }
        return { kind: "move", name: dest.name, from: from.name,
            source: (replace ? "" : "let ") + dest.name + "=move(" + from.name + ");" };
    }

    nested(depth, loop, available) {
        const inner = [...available], yes = this.block(depth, loop, inner);
        const no = this.block(depth, loop, []);
        for (let at = available.length - 1; at >= 0; at--) {
            if (!inner.includes(available[at])) available.splice(at, 1);
        }
        const i = this.pick(4);
        return { kind: "branch", i, yes, no, source: "if(" + bits[i] + "===1)" + text(yes) + "else" + text(no) };
    }

    guarded(depth, loop) {
        const body = this.block(depth, loop, []);
        const handler = this.pick(3) ? [this.note(), ...this.block(depth, loop, [])] : null;
        const after = handler && this.pick(2) ? [] : [this.note()];
        if (after.length && this.pick(3) === 0) after.push(this.check(false));
        const source = "try" + text(body) + (handler ? "catch(error)" + text(handler) : "") +
            (after.length ? "finally" + text(after) : "");
        return { kind: "guard", body, handler, after, source };
    }

    repeat(depth) {
        const name = "round" + ++this.tick, count = 1 + this.pick(2);
        const body = this.block(depth, true, []);
        const source = "for(let " + name + ":int32=0;" + name + "<" + count + ";" + name + "+=1)" + text(body);
        return { kind: "repeat", count, body, source };
    }

    block(depth, loop, available) {
        const steps = [], locals = new Set();
        for (let left = 2 + this.pick(3); left > 0; left--) {
            if (this.form !== "ordinary" && this.pick(3) === 0) steps.push(this.check(true));
            const kind = this.pick(depth === 0 ? 6 : 12);
            if (kind < 1) steps.push(this.note());
            else if (kind < 3) steps.push(this.check(false));
            else if (kind < 6) steps.push(this.transfer(available, locals));
            else if (kind < 7) {
                const body = this.block(depth - 1, loop, []);
                steps.push({ kind: "scope", body, source: text(body) });
            } else if (kind < 9) steps.push(this.nested(depth - 1, loop, available));
            else if (kind < 11) steps.push(this.guarded(depth - 1, loop));
            else steps.push(this.repeat(depth - 1));
            if (this.pick(12) === 0) {
                const kind = loop ? ["break", "continue", "return"][this.pick(3)] : "return";
                steps.push({ kind, source: kind + ";" });
                break;
            }
        }
        return steps;
    }
}

function text(steps) { return "{\n" + steps.map(step => step.source).join("\n") + "\n}"; }

// Each block owns a map in acquisition order. The last failing end wins.
// A close continues to skip handlers even if a later action replaces it with a failure.
function interpret(body, { switches, broken, last }) {
    const stack = [], trace = [];
    let position = 1, closing = false;
    const end = n => {
        trace.push(n);
        if (broken && n >= 200) return "closing " + n;
    };
    function take(name) {
        const scope = stack.findLast(owners => owners.has(name));
        const value = scope.get(name);
        scope.delete(name);
        return value;
    }
    function step(op, owners) {
        switch (op.kind) {
            case "scope": return block(op.body);
            case "note": trace.push(op.n); return;
            case "check": return switches[op.i] ? "failure" : undefined;
            case "yield":
                trace.push("y" + op.n);
                if (++position === last) { closing = true; return "closed"; }
                return;
            case "acquire": owners.set(op.name, op.n); return;
            case "move": {
                const n = take(op.from);
                const previous = owners.has(op.name) ? take(op.name) : undefined;
                owners.set(op.name, n);
                return previous === undefined ? undefined : end(previous);
            }
            case "branch": return block(switches[op.i] ? op.yes : op.no);
            case "guard": {
                let result = block(op.body);
                if (!closing && op.handler && /^(failure|closing )/.test(result)) result = block(op.handler);
                return block(op.after) ?? result;
            }
            case "repeat":
                for (let round = 0; round < op.count; round++) {
                    const result = block(op.body);
                    if (result === "break") return;
                    if (result && result !== "continue") return result;
                }
                return;
            case "break": case "continue": case "return": return op.kind;
            default: assert.fail(op.kind);
        }
    }
    function block(steps, owners = new Map()) {
        stack.push(owners);
        let way;
        if (body.form === "sequence" && stack.length === 1 && last === 1) way = "closed";
        for (const op of steps) {
            if (way) break;
            way = step(op, owners);
        }
        for (const value of [...stack.pop().values()].reverse()) way = end(value) ?? way;
        return way;
    }
    const way = block(body.steps, new Map(Object.entries(input)));
    return [...trace, way && way !== "return" ? way : "end"];
}

async function drive(host, start, form, { switches, broken, last }) {
    host.begin(broken);
    const params = Object.values(input).map(n => n >= 200 ? host.make(n) : { number: n });
    try {
        const result = start(...switches, ...params);
        if (form === "task") await result;
        if (form === "sequence") {
            for (let at = 1; ; at++) {
                if (at === last) {
                    assert.equal(result.return().done, true);
                    return [...host.trace, "closed"];
                }
                const item = result.next();
                if (item.done) break;
                host.trace.push("y" + item.value);
            }
        }
        return [...host.trace, "end"];
    } catch (error) {
        if (error.category === "Overflow" && error.operation === "Add") return [...host.trace, "failure"];
        if (/^closing \d+$/.test(error.message)) return [...host.trace, error.message];
        throw error;
    }
}

async function compare(form, size) {
    const kinds = new Map();
    const stops = form === "sequence" ? [-1, 1, 2, 3, 5] : [-1];
    for (let first = 1; first <= size; first += 10) {
        const bodies = Array.from({ length: 10 }, (_, i) => new Scopes(first + i, form));
        const source = header + bodies.map(body => body.source).join("\n");
        const { api, locate } = await run(source, { provided, rules }).catch(error => {
            throw Error(form + " from " + first + ": " + error.message, { cause: error });
        });
        const host = await import(locate("../provided.mjs"));
        for (const [i, body] of bodies.entries()) for (let choice = 0; choice < 32; choice++) for (const last of stops) {
            const seed = first + i;
            const scenario = { switches: bits.map((_, bit) => choice >> bit & 1), broken: choice >= 16, last };
            const wanted = interpret(body, scenario);
            const found = await drive(host, api["run" + seed], form, scenario);
            assert.deepEqual(found, wanted, form + " " + seed + " " + JSON.stringify(scenario) + "\n" + body.source);
            const kind = wanted.at(-1).split(" ")[0];
            kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
        }
    }
    for (const kind of ["end", "failure", "closing", ...form === "sequence" ? ["closed"] : []]) {
        assert.ok(kinds.get(kind) > 500, kind + " " + JSON.stringify([...kinds]));
    }
}

test("random scopes release what they own on every way out", () => compare("ordinary", 300));
for (const form of ["task", "sequence"]) {
    test("a random " + form + " releases what it owns on every exit", () => compare(form, 200));
}
