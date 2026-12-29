import { trace, items } from "../../support/owners.mjs";

// Generic functions in which the error of one type parameter leads to a state that no other way leads to: a value that is gone,
// that is only partly there, that has been finished, or that has another one in its place. Something is released afterwards. An
// instance whose types cannot fail does not take the way, and one whose types can fail does. Each function has a twin with the
// types of the instance written into it.
export const head = fixture => `
async function none(): Task<void> { }
${fixture?.start ?? 'async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }'}
${trace}
${items}
class Quiet implements Clone { d: int32; constructor(d: int32) { this.d = d; } [operators.clone](this: Quiet): Quiet { return new Quiet(this.d); } @drop end(this: mut<Quiet>): void { record(this.d); } }
class Loud implements Clone { d: int32; constructor(d: int32) { this.d = d; } [operators.clone](this: Loud): Loud { return new Loud(this.d); } @drop end(this: mut<Loud>): void { record(this.d); const t = start(); } }
type Good = Quiet;
type Bad = Loud;
class Box<X> { two: { a: X, b: X }; constructor(two: owned<{ a: X, b: X }>) { this.two = move(two); } }
class Side<X> { a: origins<X, a>; other: origins<Bad, other>; constructor(a: owned<X>, other: owned<Bad>) { this.a = move(a); this.other = move(other); } }
class Work<X extends Clone> { x: X; constructor(x: owned<X>) { this.x = move(x); } @finish done(this: owned<Work<X>>): void { } }
`;

// How the value is held, and what takes a part out, puts one back, hands all of it on and replaces it.
const holders = [
    {
        name: "local",
        made: "let p = move(a);",
        out: "kept.push(move(p));",
        back: x => `p = move(${x});`,
        all: "kept.push(move(p));",
        again: "p = move(e);",
    },
    {
        name: "input",
        fixed: true,
        made: "",
        out: "kept.push(move(a));",
        back: x => `a = move(${x});`,
        all: "kept.push(move(a));",
        again: "a = move(e);",
    },
    {
        name: "record",
        made: "let p: { a: X, b: X } = { a: move(a), b: move(b) };",
        out: "kept.push(move(p.a));",
        back: x => `p.a = move(${x});`,
        all: "pairs.push(move(p));",
        again: "p = { a: move(e), b: move(f) };",
    },
    {
        name: "both parts",
        made: "let p: { a: X, b: X } = { a: move(a), b: move(b) };",
        out: "kept.push(move(p.a)); kept.push(move(p.b));",
        back: x => `p.b = move(${x}); p.a = move(g);`,
        all: "pairs.push(move(p));",
        again: "p = { a: move(e), b: move(f) };",
    },
    {
        name: "object",
        made: "let p = new Side<X>(move(a), new Loud(8));",
        out: "kept.push(move(p.a));",
        back: x => `p.a = move(${x});`,
        all: "sides.push(move(p));",
        again: "p = new Side<X>(move(e), new Loud(7));",
    },
    {
        name: "nested",
        made: "let p = new Box<X>({ a: move(a), b: move(b) });",
        out: "kept.push(move(p.two.a));",
        back: x => `p.two.a = move(${x});`,
        all: "boxes.push(move(p));",
        again: "p.two = { a: move(e), b: move(f) };",
    },
    {
        name: "inner",
        made: "let p = new Box<X>({ a: move(a), b: move(b) });",
        out: "pairs.push(move(p.two));",
        back: x => `p.two = { a: move(${x}), b: move(g) };`,
        all: "boxes.push(move(p));",
        again: "p = new Box<X>({ a: move(e), b: move(f) });",
    },
    {
        name: "perhaps",
        made: "let p: X | null = move(a);",
        out: "maybes.push(move(p));",
        back: x => `p = move(${x});`,
        all: "maybes.push(move(p));",
        again: "p = move(e);",
    },
    {
        name: "work",
        bound: true,
        made: "let p = new Work<X>(move(a));",
        out: "move(p).done();",
        back: x => `p = new Work<X>(move(${x}));`,
        all: "move(p).done();",
        again: "p = new Work<X>(move(e));",
    },
];

// What the error does to it. `HOLD` is what can fail.
const effects = [
    { name: "nothing", text: () => "try { HOLD } catch { }" },
    { name: "gone after the error", text: h => `try { HOLD } catch { ${h.out} }` },
    { name: "gone without the error", text: h => `try { HOLD ${h.out} } catch { }` },
    { name: "back without the error", text: h => `${h.out} try { HOLD ${h.back("c")} } catch { }` },
    { name: "back after the error", text: h => `${h.out} try { HOLD } catch { ${h.back("c")} }` },
    { name: "replaced after the error", text: h => `try { HOLD } catch { ${h.back("c")} }` },
    { name: "replaced without the error", text: h => `try { HOLD ${h.back("c")} } catch { }` },
    { name: "gone in a finalizer", text: h => `try { try { HOLD } finally { ${h.out} } ${h.back("c")} } catch { }` },
    {
        name: "back in a finalizer",
        text: h => `${h.out} try { try { HOLD } finally { ${h.back("c")} } ${h.out} } catch { }`,
    },
    { name: "left after the error", text: () => "try { HOLD } catch { return 3; }" },
    { name: "gone and left after the error", text: h => `try { HOLD } catch { ${h.out} return 3; }` },
    { name: "failed after the error", text: () => 'try { HOLD } catch { throw new Error("y"); }' },
    { name: "left in the round after the error", loop: true, text: () => "try { HOLD } catch { break; }" },
    { name: "next round after the error", loop: true, text: () => "try { HOLD } catch { continue; }" },
    { name: "gone and next round after the error", loop: true, text: h => `try { HOLD } catch { ${h.out} continue; }` },
    { name: "after a return", text: () => "if (n === 5) { try { return 4; } finally { HOLD } }" },
    { name: "without a handler", text: () => "HOLD" },
];

// What is released afterwards.
const ends = [
    { name: "end", text: () => "" },
    { name: "return", text: () => "return 1;" },
    { name: "throw", text: () => 'throw new Error("z");' },
    { name: "break", loop: true, text: () => "break;" },
    { name: "store", text: h => h.again },
    { name: "store of a part", text: h => h.back("d") },
    { name: "store in a finalizer", text: h => `try { n = n + 1; } finally { ${h.back("d")} }` },
    { name: "handed on", text: h => h.all },
    { name: "handed on and stored", text: h => `${h.all} ${h.again} ${h.all}` },
    { name: "part handed on and stored", text: h => `${h.out} ${h.back("d")} ${h.all}` },
    { name: "stored and handed on", text: h => `${h.back("d")} ${h.all}` },
    { name: "all stored and handed on", text: h => `${h.again} ${h.all}` },
    { name: "another error", text: () => "others.clear();" },
    {
        name: "handed on after another error",
        text: h => `try { others.clear(); } catch { ${h.all} return 6; } ${h.all}`,
    },
    { name: "handed on without another error", text: h => `others.clear(); ${h.all}` },
];

const gates = [
    { name: "elements", text: "us.clear();" },
    { name: "store", taken: true, text: "t = move(u);" },
];

const guards = [
    { name: "handler", text: body => `try { ${body} } catch { record(8); return 2; }` },
    { name: "finalizer", text: body => `try { ${body} } finally { record(9); }` },
];

const types = ["int32", "Good", "Bad"];
const classes = new Map([
    ["Good", "Quiet"],
    ["Bad", "Loud"],
]);
const valueOf = (type, digit) => (type === "int32" ? String(digit) : `new ${classes.get(type)}(${digit})`);

const values = ["a", "b", "c", "d", "e", "f", "g"];

function bodyOf({ holder, effect, end, gate, guard, outside }) {
    const after = end.text(holder),
        steps = `${effect.text(holder)} ${after}`;
    // Without the error there is one round.
    const round = /^(return|throw|break)/.test(after) ? steps : `{ ${steps} } break;`;
    const inside = (
        effect.loop || end.loop
            ? outside
                ? `{ ${holder.made} while (true) { ${round} } }`
                : `while (true) { ${holder.made} ${round} }`
            : `{ ${holder.made} ${steps} }`
    ).replaceAll("HOLD", gate.text);
    const used = values.filter(name => new RegExp(`\\bmove\\(${name}\\)`).test(inside)),
        taken = gate.taken ? ", u: owned<T>" : "";
    const lists =
        "kept: mut<X[]>, others: mut<X[]>, pairs: mut<{ a: X, b: X }[]>, boxes: mut<Box<X>[]>, sides: mut<Side<X>[]>, maybes: mut<(X | null)[]>";
    const text = `(n0: int32, t: mut<T>, us: mut<T[]>${taken}, ${lists}${used.map(name => `, ${name}: owned<X>`).join("")}): int32 { let n = n0; ${guard.text(inside)} return 7; }`;
    return { text, used, taken: gate.taken };
}

const written = (text, t, x) => text.replace(/\bT\b/g, t).replace(/\bX\b/g, x);

function caller(call, { used, taken }, t, x) {
    const inputs = used.map(name => `, ${valueOf(x, values.indexOf(name) + 1)}`).join("");
    return `export function run(n: int32): string { let code: int32 = 0; try { let t: ${t} = ${valueOf(t, 1)}; let us: ${t}[] = [${valueOf(t, 2)}]; let kept: ${x}[] = []; let others: ${x}[] = [${valueOf(x, 9)}]; let pairs: { a: ${x}, b: ${x} }[] = []; let boxes: Box<${x}>[] = []; let sides: Side<${x}>[] = []; let maybes: (${x} | null)[] = []; code = ${call}(n, t, us${taken ? `, ${valueOf(t, 3)}` : ""}, kept, others, pairs, boxes, sides, maybes${inputs}); record(0); } catch { code += 90; } return \`\${history()} \${code}\`; }`;
}

// Every one of them, or one of `every`: `{ name, template, generic, written }`.
export function* programs(every = 1, from = 0, fixture) {
    let count = 0;
    for (const holder of holders) {
        for (const effect of effects) {
            for (const end of ends) {
                for (const gate of gates) {
                    for (const guard of guards) {
                        // An input does not get another value.
                        if (holder.fixed && /\ba = /.test(effect.text(holder) + end.text(holder))) {
                            continue;
                        }
                        for (const outside of effect.loop || end.loop ? [false, true] : [false]) {
                            for (const bound of holder.bound ? [true] : [true, false]) {
                                for (const t of types) {
                                    for (const x of types) {
                                        count += 1;
                                        if (count % every !== from) {
                                            continue;
                                        }
                                        const body = bodyOf({ holder, effect, end, gate, guard, outside });
                                        const name = [
                                            holder.name,
                                            effect.name,
                                            end.name,
                                            gate.name,
                                            guard.name,
                                            outside ? "outside" : "inside",
                                            bound ? "Clone" : "any",
                                            t,
                                            x,
                                        ].join(" / ");
                                        const template = `${head(fixture)}function g<T extends Clone, X${bound ? " extends Clone" : ""}>${body.text}\n`;
                                        yield {
                                            name,
                                            template,
                                            generic: template + caller(`g<${t}, ${x}>`, body, t, x),
                                            written: `${head(fixture)}function g${written(body.text, t, x)}\n${caller("g", body, t, x)}`,
                                        };
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
