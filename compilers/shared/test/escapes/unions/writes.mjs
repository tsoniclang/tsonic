import { numbered, startLog } from "../../support/owners.mjs";

// A write to a place behind a condition, with a statement between the two that can change the place, change the one beside it, or
// leave. As in `conditions.mjs`, there are two programs for each way of a condition: one needs the type `K | null` of the place, and
// the other one stores a value there that has to be finished. Both are right, or both are wrong. `possible` says whether a `Tx` can
// be lost, without asking the compiler.
import { answers, branch, given, inputs, members, parts, random } from "./conditions.mjs";

const head = `${numbered}
class Tx { id: int32; constructor(log: Logs) { this.id = fresh(log); } @finish end(this: owned<Tx>): void { record(this.id); } }
class D implements Clone { id: int32; constructor(id: int32) { this.id = id; } [operators.clone](this: D): D { return new D(this.id); } @drop end(this: mut<D>): void { record(this.id); } }
type K = D;
type U = Tx | K | null;
function settle(w: owned<U>): void { if (is<Tx>(w)) { move(w).end(); } }
function flip(b: boolean): boolean { return !b; }
function may(b: boolean): void { if (b) throw new Error("may"); }
function make(log: Logs, w: int32): U { return w === 0 ? new Tx(log) : w === 1 ? new D(fresh(log)) : null; }
`;
const closed = `function view(w: K | null): void { }
function put(w: mut<U>): boolean { return true; }
function install(w: mut<U>, log: Logs): void { if (w === null) w = new Tx(log); }
`;
// `T` is another arm in the definition, and the same one as `K` in the instance.
const open = `type G<T> = Tx | T | K | null;
function view<T>(w: T | K | null): void { }
function put<T extends Clone>(w: mut<G<T>>): boolean { return true; }
function install<T extends Clone>(w: mut<G<T>>, log: Logs): void { if (w === null) w = new Tx(log); }
`;

// What a statement does with a state: the states after it that go on. `lost` is there if it wrote over a `Tx`.
const same = at => [at],
    filled = name => at => [{ ...at, [name]: at[name] === "null" ? "Tx" : at[name] }];
const stored = value => at => [{ ...at, w: value, lost: at.lost || at.w === "Tx" }];
const when = (name, run) => at => (at[name] ? run(at) : [at]);
const between = [
    [() => "", same],
    [x => `install(${x}, log);`, filled("w")],
    [(x, y) => `install(${y}, log);`, filled("v")],
    [x => `if (b) install(${x}, log);`, when("b", filled("w"))],
    [(x, y) => `if (b) install(${x}, log); else install(${y}, log);`, at => filled(at.b ? "w" : "v")(at)],
    [x => `for (let j: int32 = 0; j < 2; j += 1) { install(${x}, log); }`, filled("w")],
    [
        (x, y) => `for (let j: int32 = 0; j < 2; j += 1) { if (c) continue; install(${y}, log); }`,
        at => (at.c ? [at] : filled("v")(at)),
    ],
    [x => `try { install(${x}, log); } finally { }`, filled("w")],
    [x => `try { } finally { if (c) install(${x}, log); }`, when("c", filled("w"))],
    [x => `try { may(b); } catch { install(${x}, log); }`, when("b", filled("w"))],
    [x => `try { may(b); install(${x}, log); } catch { }`, at => (at.b ? [at] : filled("w")(at))],
    [(x, y) => `try { may(c); } catch { install(${y}, log); }`, when("c", filled("v"))],
    [x => `try { may(b); } catch { return; }`, at => (at.b ? [] : [at])],
    [(x, y, type) => `{ let z: mut<${type}> = ${x}; install(z, log); }`, filled("w")],
    [(x, y, type) => `{ let z: mut<${type}> = ${y}; install(z, log); }`, filled("v")],
    [x => `{ let set = (): void => { install(${x}, log); }; set(); }`, filled("w")],
    [() => "if (b) return;", at => (at.b ? [] : [at])],
    [x => `if (${x} !== null) return;`, at => (at.w === "null" ? [at] : [])],
    [x => `if (is<Tx>(${x})) return;`, at => (at.w === "Tx" ? [] : [at])],
    [x => `${x} = null;`, stored("null")],
    [x => `if (c) ${x} = null;`, when("c", stored("null"))],
];

const body = (x, y, type) => ({ x, y, type });
const holder =
    method => `class H { w: origins<U, w>; v: origins<U, v>; constructor(w: owned<U>, v: owned<U>) { this.w = move(w); this.v = move(v); }
    @finish close(this: owned<H>): void { settle(move(this.w)); settle(move(this.v)); } ${method} }`;
const places = [
    {
        id: "lent",
        ...body("w", "v", "U"),
        head: closed,
        call: `let one = make(log, w); let two = make(log, v); f(one, two, ${given}); settle(move(one)); settle(move(two));`,
        around: text => `function f(w: mut<U>, v: mut<U>, ${inputs}): void { ${text} }`,
    },
    {
        id: "field",
        ...body("this.w", "this.v", "U"),
        head: closed,
        call: `let held = new H(make(log, w), make(log, v)); held.f(${given}); move(held).close();`,
        around: text => holder(`f(this: mut<H>, ${inputs}): void { ${text} }`),
    },
    {
        id: "element",
        ...body("w[0]", "w[1]", "U"),
        head: closed,
        call: `let held: U[2] = [make(log, w), make(log, v)]; f(held, ${given}); const [one, two] = move(held); settle(move(one)); settle(move(two));`,
        around: text => `function f(w: mut<U[2]>, ${inputs}): void { ${text} }`,
    },
    {
        id: "generic",
        ...body("w", "v", "G<T>"),
        head: open,
        call: `let one = make(log, w); let two = make(log, v); f<K>(one, two, ${given}); settle(move(one)); settle(move(two));`,
        around: text =>
            `function f<T extends Clone>(w: mut<G<T>>, v: mut<G<T>>, ${inputs}): void { ${text.replace(/\b(view|put|install)\(/g, "$1<T>(")} }`,
    },
];

const states = members.flatMap(w =>
    members.flatMap(v =>
        answers.flatMap(b => answers.flatMap(c => answers.map(d => ({ w, v, b, c, d, lost: false })))),
    ),
);

// `run` of the second program gives how many of its runs lost a value or ended one twice.
const run = call => `
export function run(): int32 {
    let wrong: int32 = 0;
    for (let i: int32 = 0; i < 72; i += 1) {
        ${startLog()} const w = i % 3; const v = i / 3 % 3; const at = i / 9; const b = at % 2 === 0; const c = at % 4 < 2; const d = at < 4;
        { ${call} }
        if (released() < 0) wrong += 1;
    }
    return wrong;
}
`;

export function* writes(count, seed = 1) {
    const pick = random(seed),
        build = parts(pick);
    for (let next = 0; next < count; next += 1) {
        const place = places[next % places.length],
            [text, change] = between[pick(between.length)],
            condition = build(pick(3)),
            taken = pick(4) !== 0;
        const { x, y, type } = place,
            test = condition.text(x),
            then = text(x, y, type);
        const after = states.flatMap(at =>
            condition
                .run(at)
                .filter(([, yes]) => yes === taken)
                .flatMap(([to]) => change(to)),
        );
        if (after.length === 0) {
            continue;
        }
        const program = last => head + place.head + place.around(branch(test, taken, `${then} ${last}`, ""));
        yield {
            name: `${place.id} / ${test} / ${taken} / ${then}`,
            typed: program(`view(${x});`),
            duty: program(`${x} = new Tx(log);`) + run(place.call),
            possible: after.some(at => at.lost || at.w === "Tx"),
        };
    }
}
