// Bodies that nobody has thought of. Each one works with places whose type is a union: `Tx` has to be finished, `K` cleans itself up, `P`
// and `null` need nothing. A body is made of random statements. Some of them can fail, wait, or leave before the end. `judge.mjs` says
// what the program does and what is wrong with it. The generator only guesses which arms are possible at a place, so that most
// programs come close to a right one. Its guess decides nothing.

// In one program of four the release of `P` fails.
const plain = "class P { d: int32; constructor(d: int32) { this.d = d; } }", failing = "class P { d: int32; constructor(d: int32) { this.d = d; } @drop end(this: mut<P>): void { const t = start(); } }";
const head = `async function none(): Task<void> {}
async function start(): Task<void> { try { await none(); } finally { throw new Error("start"); } }
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
type Logs = Shared<Log>;
function mark(log: Logs, d: int32): void { log.value.n.store((log.value.n.load() * 31 + d) % 1000003); }
class Tx { log: Logs; d: int32; constructor(log: Logs, d: int32) { this.log = copy(log); this.d = d; } @finish end(this: owned<Tx>): void { mark(this.log, 1000 + this.d); } }
class K { log: Logs; d: int32; constructor(log: Logs, d: int32) { this.log = copy(log); this.d = d; } @drop end(this: mut<K>): void { mark(this.log, this.d); } }
class Bad { log: Logs; d: int32; constructor(log: Logs, d: int32) { this.log = copy(log); this.d = d; } @drop end(this: mut<Bad>): void { mark(this.log, this.d); const t = start(); } }
type U = Tx | K | P | null;
function made(log: Logs, a: boolean, b: boolean, d: int32): U { if (a) { if (b) return new Tx(log, d); return new K(log, d); } if (b) return new P(d); return null; }
function some(log: Logs, a: boolean, b: boolean, d: int32): K | P | null { if (a) { if (b) return new K(log, d); return new P(d); } return null; }
function maybe(log: Logs, c: boolean, d: int32): void { mark(log, d); if (c) throw new Error("maybe"); }
async function later(log: owned<Logs>, c: owned<boolean>, d: int32): Task<void> { const k = new K(log, d); await none(); if (c) throw new Error("later"); }
function* items(log: owned<Logs>, d: owned<int32>): Sequence<int32> { const k = new K(log, d); try { yield 1; yield 2; } finally { mark(log, d + 500); } }
function look<T>(x: T): void { }
function touch<T>(x: mut<T>): void { }
function pass<T>(x: owned<T>): T { return move(x); }
function put(x: owned<U>): void { if (is<Tx>(x)) move(x).end(); }
`;

// The arms that a place can have, and that it can be without a value.
const tx = 1, k = 2, p = 4, nothing = 8, all = 15, gone = 16;
const names = [["Tx", tx], ["K", k], ["P", p], ["null", nothing]];
const closed = [["Tx", tx], ["K", k], ["P", p], ["Tx | K", tx | k], ["K | P", k | p], ["Tx | P", tx | p], ["null", nothing]];
// In a generic function the arm to finish is `T`. Nothing can ask for it.
const open = [["K", k], ["P", p], ["K | P", k | p], ["null", nothing]];

// Text with parts that can be left out or taken alone. That makes a failing program smaller.
const node = (kind, ...parts) => ({ kind, parts });
export const textOf = part => typeof part === "string" ? part : part.parts.map(textOf).join("");

const either = (one, two) => {
    if (one === null || two === null) return one ?? two;
    return new Map([...one].filter(([name]) => two.has(name)).map(([name, arms]) => [name, arms | two.get(name)]));
};
const only = (env, x, arms) => {
    if (env === null || (env.get(x) & arms) === 0 || (env.get(x) & gone) !== 0) return null;
    return new Map(env).set(x, env.get(x) & arms);
};

// Numbers that look random and are the same each time.
export function random(seed) {
    let at = seed * 7919 + 13;
    return count => { at = Math.imul(at, 1103515245) + 12345 >>> 0; return (at >>> 9) % count; };
}

class Bodies {
    constructor(pick, how) {
        this.pick = pick;
        this.how = how;
        this.arms = how.generic ? open : closed;
        // How often it remembers to finish a value, and how many statements it can write.
        this.care = this.one([95, 90, 90, 75, 45]);
        this.fuel = this.one([14, 12, 7, 4]);
        this.digits = 0;
        this.flags = 0;
        this.locals = 0;
        this.head = `${this.pick(4) === 0 ? failing : plain}\n${head}`;
    }

    one(row) { return row[this.pick(row.length)]; }
    careful() { return this.pick(100) < this.care; }
    digit() { return this.digits += 1; }
    flag() { return `c${this.flags++}`; }
    here(env) { return [...env.keys()].filter(x => (env.get(x) & gone) === 0); }

    // A value for a new owner: its text and the arms that it can have. `self` is the place that gets it.
    value(env, self) {
        const { generic, fresh } = this.how, d = this.digit(), others = fresh ? [] : this.here(env).filter(x => x !== self);
        const kind = this.pick(12);
        if (kind < 2) return ["null", nothing];
        if (kind < 4) return generic ? ["given.pop()", tx | nothing] : [`new Tx(log, ${d})`, tx];
        if (kind < 6) return [`new K(log, ${d})`, k];
        if (kind < 7) return [`new P(${d})`, p];
        if (kind < 9 && this.flags < 5) return generic ? [`some(log, ${this.flag()}, ${this.flag()}, ${d})`, all & ~tx] : [`made(log, ${this.flag()}, ${this.flag()}, ${d})`, all];
        if (others.length === 0) return [`new K(log, ${d})`, k];
        const x = this.one(others), arms = env.get(x);
        env.set(x, gone);
        return this.pick(3) === 0 ? [`pass<${this.how.type}>(move(${x}))`, all] : [`move(${x})`, arms];
    }

    // Finishes what is in the place, if that is needed.
    finish(env, x, out) {
        const arms = env.get(x);
        if ((arms & gone) !== 0 || (arms & tx) === 0 || this.how.fresh && x.startsWith("this.")) return;
        env.set(x, arms & ~tx | gone);
        if (this.how.generic) out.push(node("statement", `if (!is<K | P>(${x})) { if (${x} !== null) taken.add(move(${x})); }`));
        else out.push(node("statement", this.pick(4) === 0 ? `put(move(${x}));` : `if (is<Tx>(${x})) move(${x}).end();`));
    }

    settle(env, out) { for (const x of [...env.keys()]) if (this.careful()) this.finish(env, x, out); }

    // A condition, and the arms that are possible on both ways. `leaf` is one test in it, taken alone.
    condition(env, depth) {
        const kind = this.pick(depth > 0 ? 10 : 4), here = this.here(env);
        if (kind === 3 && this.flags < 6) return { text: node("condition", this.flag()), ways: at => [at, at], leaf: null };
        if (kind < 4) {
            const x = this.one(here), [name, arms] = this.one(this.arms), not = this.pick(2) === 0;
            const text = name === "null" ? `${x} ${not ? "!==" : "==="} null` : `${not ? "!" : ""}is<${name}>(${x})`;
            const ways = at => not ? [only(at, x, all & ~arms), only(at, x, arms)] : [only(at, x, arms), only(at, x, all & ~arms)];
            return { text: node("condition", text), ways, leaf: ways };
        }
        const one = this.condition(env, depth - 1);
        if (kind === 4) return { text: node("condition", "!(", one.text, ")"), ways: at => one.ways(at).reverse(), leaf: one.leaf };
        const two = this.condition(env, depth - 1), leaf = this.pick(2) === 0 ? one.leaf ?? two.leaf : two.leaf ?? one.leaf;
        if (kind === 5 && this.flags < 6) {
            const ways = at => { const [a, b] = [one.ways(at), two.ways(at)]; return [either(a[0], b[0]), either(a[1], b[1])]; };
            return { text: node("condition", `(${this.flag()} ? `, one.text, " : ", two.text, ")"), ways, leaf };
        }
        const both = kind < 8;
        const ways = at => {
            const [yes, no] = one.ways(at), next = two.ways(both ? yes : no);
            return both ? [next[0], either(no, next[1])] : [either(yes, next[0]), next[1]];
        };
        return { text: node("condition", "(", one.text, both ? " && " : " || ", two.text, ")"), ways, leaf };
    }

    // Both ways of a condition. Sometimes it believes that one test decides alone. Then only the condition is wrong with the program.
    ways(env, condition) {
        const right = condition.ways(env);
        if (condition.leaf === null || this.pick(3) !== 0) return right;
        const other = condition.leaf(env), side = this.pick(2);
        if (right[side] !== null && other[side] !== null) right[side] = other[side];
        return right;
    }

    // Statements with a scope of their own. The result is the text and what is possible at the end, or null if nothing gets there.
    block(before, depth, how) {
        const out = [], own = [];
        let env = new Map(before);
        for (let count = 1 + this.pick(4); count > 0 && this.fuel > 0 && env !== null; count -= 1) {
            this.fuel -= 1;
            env = this.statement(env, depth, how, out, own);
        }
        if (env !== null) {
            for (const x of own) if (this.careful()) this.finish(env, x, out);
            for (const x of own) env.delete(x);
        }
        return [node("block", "{ ", ...out.flatMap(row => [row, " "]), "}"), env];
    }

    statement(env, depth, how, out, own) {
        const here = this.here(env), inner = depth > 0, kind = this.pick(36);
        const say = (...parts) => { out.push(node("statement", ...parts)); return env; };
        const arm = (at, to = how) => at === null ? [node("block", "{ }"), null] : this.block(at, depth - 1, to);
        if (kind < 2 && this.locals < 4) {
            const x = `v${this.locals++}`, [text, arms] = this.value(env, x);
            say(`let ${x}: ${this.how.type} = ${text};`);
            own.push(x);
            return env.set(x, arms);
        }
        if (kind < 8 && env.size > 0) {
            const x = this.one([...env.keys()]);
            if (this.careful()) this.finish(env, x, out);
            const [text, arms] = this.value(env, x);
            say(`${x} = ${text};`);
            return env.set(x, arms);
        }
        if (kind < 14 && inner && here.length > 0) {
            const condition = this.condition(env, this.pick(3)), loop = this.pick(6) === 0, [yes, no] = this.ways(env, condition);
            if (yes === null || no === null) return env;
            if (loop) {
                const i = `i${this.digit()}`, [body, end] = arm(yes, { ...how, loop: true });
                say(`for (let ${i} = 0; ${i} < 3 && `, condition.text, `; ${i} += 1) `, body);
                return either(either(no, end), env);
            }
            const [first, one] = arm(yes), [second, two] = this.pick(2) === 0 ? arm(no) : [null, no];
            say("if (", condition.text, ") ", first, ...second === null ? [] : [node("optional", " else ", second)]);
            return either(one, two);
        }
        if (kind < 17 && inner && here.length > 0) return this.choice(env, this.one(here), arm, say);
        if (kind < 20 && inner) return this.region(env, depth, how, say);
        if (kind < 22 && inner) {
            const i = `i${this.digit()}`, each = this.pick(2) === 0;
            if (each) this.settle(env, out);
            const [body, end] = arm(env, { ...how, loop: true });
            say(each ? `for (const ${i} of items(copy(log), ${this.digit()})) ` : `for (let ${i} = 0; ${i} < 2; ${i} += 1) `, body);
            return either(env, end);
        }
        if (kind === 22 && here.length > 0) {
            const x = this.one(here);
            if (this.pick(2) === 0) return say(`look<${this.how.type}>(${x});`);
            say(`touch<${this.how.type}>(${x});`);
            return env.set(x, all);
        }
        if (kind === 23) return say(`const o${this.digit()} = new K(log, ${this.digits});`);
        if (kind === 24 && this.how.waits !== undefined && !how.last) {
            this.settle(env, out);
            return say(this.how.waits === "yield" ? this.one([`yield ${this.digit()};`, `yield* items(copy(log), ${this.digit()});`]) : this.flags < 6 ? `await later(copy(log), ${this.flag()}, ${this.digit()});` : "await none();");
        }
        if (kind < 28) {
            // Everything that can fail, also at the end of the scope.
            this.settle(env, out);
            if (kind === 25) return say(this.pick(2) === 0 ? `const t${this.digit()} = start();` : `const b${this.digit()} = new Bad(log, ${this.digits});`);
            if (kind === 26 && inner) { say(`throw new Error("${this.digit()}");`); return null; }
            return this.flags < 6 ? say(`maybe(log, ${this.flag()}, ${this.digit()});`) : say(`mark(log, ${this.digit()});`);
        }
        if (kind < 31 && inner) return this.leave(env, how, out, say);
        if (kind === 31 && inner) {
            const [body, end] = arm(env);
            say(body);
            return end;
        }
        if (here.length > 0) this.finish(env, this.one(here), out);
        return env;
    }

    // A `switch` over the arms that are possible, in groups.
    choice(env, x, arm, say) {
        const left = names.filter(([, bit]) => (env.get(x) & bit) !== 0), parts = [];
        let end = null;
        if (left.length < 2) return env;
        left.sort(() => this.pick(3) - 1);
        // Nothing can ask for `T`.
        if (this.how.generic) left.sort((a, b) => (a[1] === tx ? 1 : 0) - (b[1] === tx ? 1 : 0));
        while (left.length > 0) {
            const group = left.splice(0, 1 + this.pick(2)), arms = group.reduce((sum, [, bit]) => sum | bit, 0);
            const rest = left.length === 0 && (this.how.generic || this.pick(2) === 0);
            const label = rest ? "default:" : group.map(([name]) => name === "null" ? "case null:" : `case is<${name}>:`).join(" ");
            const [body, after] = arm(only(env, x, arms));
            parts.push(` ${label} `, body);
            end = either(end, after);
        }
        say(`switch (${x}) {`, ...parts, " }");
        return end;
    }

    region(env, depth, how, say) {
        const form = this.pick(3), [body, first] = this.block(env, depth - 1, how);
        let middle = either(env, first), after = first, parts = [];
        if (form !== 1) {
            const [handler, second] = this.block(middle, depth - 1, how);
            parts.push(node("optional", " catch ", handler));
            after = either(first, second);
            middle = either(middle, second);
        }
        if (form !== 0) {
            const [finalizer, last] = this.block(middle, depth - 1, { last: true, leaves: this.pick(4) === 0, loop: how.loop && this.pick(3) === 0 });
            parts.push(node("optional", " finally ", finalizer));
            after = after === null || last === null ? null : new Map([...after].map(([x, arms]) => [x, last.get(x) === middle.get(x) ? arms : last.get(x)]));
        }
        say("try ", body, ...parts);
        return after;
    }

    leave(env, how, out, say) {
        if (how.loop && this.pick(2) === 0) { say(this.one(["break;", "continue;"])); return null; }
        if (this.how.leaves === undefined || how.last && !how.leaves) return env;
        const [text] = this.how.leaves === "value" ? this.value(env, null) : [""];
        this.settle(env, out);
        say(`return${text === "" ? "" : ` ${text}`};`);
        return null;
    }
}

const inputs = count => Array.from({ length: count }, (_, at) => `, c${at}: boolean`).join("");
const kept = count => inputs(count).replaceAll("boolean", "owned<boolean>");
const answers = count => Array.from({ length: count }, (_, at) => `, ((way >> ${at}) & 1) === 1`).join("");
const main = (call, how = "") => `export ${how === "" ? "function" : "async function"} run(way: int32): ${how === "" ? "int32" : "Task<int32>"} { const log = new Shared<Log>(new Log()); try { ${call} mark(log, 88); } catch { mark(log, 99); } return log.value.n.load(); }`;
const holder = more => `class H { log: Logs; w: int32; s: U; t: U; ${more} }`;
const filled = "constructor(log: Logs, w: int32, s: owned<U>, t: owned<U>) { this.log = copy(log); this.w = w; this.s = move(s); this.t = move(t); }";
const done = "@finish done(this: owned<H>): void { if (is<Tx>(this.s)) move(this.s).end(); if (is<Tx>(this.t)) move(this.t).end(); }";

// Where the two places are. `first` is what they hold at the beginning, `body` the statements, and `count` the number of answers. Without
// `known` the first value counts by its type.
const places = {
    local: { at: ["a", "b"], known: true, leaves: "value", around: (body, first, count) =>
        `function f(log: Logs${inputs(count)}): U { let a: U = ${first[0]}; let b: U = ${first[1]}; ${body} return null; }\n${main(`const r = f(log${answers(count)}); mark(log, 77); put(move(r));`)}` },
    input: { at: ["a", "b"], leaves: "value", around: (body, first, count) =>
        `function f(log: Logs, a: owned<U>, b: owned<U>${inputs(count)}): U { ${body} return null; }\n${main(`const r = f(log, ${first.join(", ")}${answers(count)}); mark(log, 77); put(move(r));`)}` },
    sequence: { at: ["a", "b"], known: true, leaves: "nothing", waits: "yield", around: (body, first, count) =>
        `function* f(log: owned<Logs>${kept(count)}): Sequence<int32> { let a: U = ${first[0]}; let b: U = ${first[1]}; ${body} }\n${
            main(`let left = way >> ${count}; for (const n of f(copy(log)${answers(count)})) { mark(log, 300 + n); if (left === 1) break; left = left === 0 ? 0 : left - 1; }`)}`, more: 2 },
    task: { at: ["a", "b"], known: true, leaves: "nothing", waits: "await", around: (body, first, count) =>
        `async function f(log: owned<Logs>${kept(count)}): Task<void> { let a: U = ${first[0]}; let b: U = ${first[1]}; ${body} }\n${
            main(`const t = f(copy(log)${answers(count)}); mark(log, 66); if (((way >> ${count}) & 1) === 0) { await move(t); }`, "async")}`, more: 1 },
    generic: { at: ["a", "b"], known: true, leaves: "nothing", generic: true, type: "T | K | P | null", around: (body, first, count) =>
        `class X { log: Logs; d: int32; constructor(log: Logs, d: int32) { this.log = copy(log); this.d = d; } @drop end(this: mut<X>): void { mark(this.log, this.d); } }
function f<T>(log: Logs, given: mut<T[]>, taken: mut<T[]>${inputs(count)}): void { let a: T | K | P | null = ${first[0]}; let b: T | K | P | null = ${first[1]}; ${body} }
${["X", "K"].map(type => `function with${type}(log: Logs, way: int32): void { let given: ${type}[] = [${[1, 2, 3, 4].map(n => `new ${type}(log, ${2000 + n})`).join(", ")}]; let taken: ${type}[] = []; f<${type}>(log, given, taken${answers(count)}); mark(log, 77); }`).join("\n")}
${main(`if (((way >> ${count}) & 1) === 0) withX(log, way); else withK(log, way);`)}`, more: 1 },
    // Each field gets its last value at the end, so the object is always complete.
    constructor: { at: ["this.s", "this.t"], fresh: true, around: (body, first, count) =>
        `${holder(`constructor(log: Logs${inputs(count)}) { this.log = copy(log); this.w = 0; ${body} this.s = ${first[0]}; this.t = ${first[1]}; } ${done}`)}\n${main(`const h = new H(log${answers(count)}); move(h).done();`)}` },
    finisher: { at: ["this.s", "this.t"], leaves: "nothing", around: (body, first, count) =>
        `${holder(`${filled} @finish done(this: owned<H>): void { const log = copy(this.log); const way = this.w; ${Array.from({ length: count }, (_, at) => `const c${at} = ((way >> ${at}) & 1) === 1; `).join("")}${body} }`)}\n${
            main(`const h = new H(log, way, ${first.join(", ")}); move(h).done();`)}` },
    object: { at: ["h.s", "h.t"], around: (body, first, count) =>
        `${holder(`${filled} ${done}`)}\nfunction f(log: Logs${inputs(count)}): void { let h = new H(log, 0, ${first.join(", ")}); { ${body} } move(h).done(); }\n${main(`f(log${answers(count)});`)}` },
};
export const forms = Object.keys(places);

// A program: its text, how many inputs `run` has, and the body for `smaller`.
function made(form, bodies, body, first) {
    const place = places[form], count = bodies.flags;
    // The first values can use answers too. Outside of the body they are read from the input.
    const outside = place.known || place.fresh ? first : first.map(text => text.replace(/\bc(\d)\b/g, "((way >> $1) & 1) === 1"));
    const inner = form === "object" ? first.map(text => text) : outside;
    const text = textOf(body).slice(2, -2);
    return { name: form, source: `${bodies.head}${place.around(text, inner, count)}\n`, ways: 1 << count + (place.more ?? 0), body, with: other => made(form, bodies, other, first) };
}

export function* programs(count, seed = 1, wanted = forms) {
    const pick = random(seed);
    for (let done = 0; done < count; ) {
        const form = wanted[pick(wanted.length)], place = places[form], bodies = new Bodies(pick, { type: "U", ...place });
        const env = new Map(), first = [];
        for (const x of place.at) {
            const [text, arms] = bodies.value(new Map(), x);
            first.push(text);
            env.set(x, place.fresh ? gone : place.known ? arms : all);
        }
        const [body, end] = bodies.block(env, 3, {});
        if (end !== null && !place.fresh) {
            const last = [];
            if (form === "object") {
                for (const x of place.at) if ((end.get(x) & gone) !== 0) last.push(node("statement", `${x} = null;`));
            } else bodies.settle(end, last);
            body.parts.splice(-1, 0, ...last.flatMap(row => [row, " "]));
        }
        if (bodies.flags > 6) continue;
        done += 1;
        yield made(form, bodies, body, first);
    }
}

// Programs with less in them: without a statement, with the inside of one in its place, or with a part of a condition.
function* smaller(part) {
    if (typeof part === "string") return;
    for (const [at, inner] of part.parts.entries()) {
        if (typeof inner === "string") continue;
        const put = (...rows) => node(part.kind, ...part.parts.slice(0, at), ...rows, ...part.parts.slice(at + 1));
        if (inner.kind === "statement" || inner.kind === "optional") yield put();
        const blocks = row => row.parts.flatMap(next => typeof next === "string" ? [] : next.kind === "block" ? [next] : next.kind === "optional" ? blocks(next) : []);
        if (inner.kind === "statement") for (const block of blocks(inner)) yield put(...block.parts.slice(1, -1));
        if (inner.kind === "condition") for (const next of inner.parts) if (typeof next !== "string") yield put(next);
        for (const next of smaller(inner)) yield put(next);
    }
}

// The smallest program in which `same` still holds.
export async function least(program, same) {
    let best = program;
    for (let again = true; again;) {
        again = false;
        for (const body of smaller(best.body)) {
            const next = best.with(body);
            if (!await same(next)) continue;
            best = next;
            again = true;
            break;
        }
    }
    return best;
}
