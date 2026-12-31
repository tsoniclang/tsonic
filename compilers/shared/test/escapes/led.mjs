import { trace } from "../support/owners.mjs";

// What a function does in a handler or in a finalizer that only a failed release leads to. Each program has a twin in which a call
// with a written `throw` leads to the same place. Both have the same findings, the same result and the same releases. The values
// `p` and `q` of each function have a cleanup method that cannot fail.
const head = fixture => `
async function tick(): Task<void> { }
${fixture?.start ?? 'async function start(): Task<void> { try { await tick(); } finally { throw new Error("close"); } }'}
function* steps(): Sequence<int32> { try { yield 1; yield 2; } finally { throw new Error("close"); } }
${trace}
class R { d: int32; constructor(d: int32) { this.d = d; } look(): void { } @drop end(this: mut<R>): void { record(this.d); } }
class Ticket { d: int32; constructor() { this.d = 1; } @finish end(this: owned<Ticket>): void { } }
class Lent { r: borrow<R>; constructor(r: R) { this.r = r; } see(): int32 { return this.r.d; } }
class Pair { a: R; b: R; constructor() { this.a = new R(5); this.b = new R(6); } }
class Holds { t: ${fixture?.type ?? "Task<void>"}; constructor(t: owned<${fixture?.type ?? "Task<void>"}>) { this.t = move(t); } look(): int32 { return 1; } }
class Closes { n: int32; constructor() { this.n = 1; } @drop end(this: mut<Closes>): void { const t = start(); } }
function fails(): void { throw new Error("x"); }
function late(): void { const t = start(); }
function take(r: owned<R>): void { }
function look(r: owned<R>): int32 { return 3; }
`;

// What leads to the place, and the twin if it is not only `fails();`.
const thrown = "fails();";
const leads = (type = "Task<void>") => [
    ["end of a scope", "{ const t = start(); }"],
    ["temporary", "new Holds(start()).look();"],
    ["old value", `{ let t: ${type} | null = start(); t = null; }`],
    ["elements", `{ let ts: ${type}[] = [start()]; ts.clear(); }`],
    ["field", "{ const h = new Holds(start()); }"],
    ["cleanup method", "{ const c = new Closes(); }"],
    ["called function", "late();"],
    ["function value", "{ const h = new Holds(start()); const f = move((): int32 => h.look()); }"],
    ["sequence", "for (const x of steps()) { break; }"],
    ["break", "while (true) { const t = start(); break; }"],
    // Nobody gets the result. It is released after everything else that the return leaves on the way.
    ["return", "{ const t = start(); return 8; }", "{ const r = new R(6); fails(); return 8; }"],
    [
        "return behind another value",
        "{ const s = new R(5); const t = start(); return 8; }",
        "{ const r = new R(6); const s = new R(5); fails(); return 8; }",
    ],
    [
        "return out of two scopes",
        "{ const s = new R(5); while (true) { const t = start(); return 8; } }",
        "{ const r = new R(6); const s = new R(5); fails(); return 8; }",
    ],
];

// Where the statements stand.
const places = [
    ["handler", (lead, text) => `try { ${lead} } catch { ${text} }`],
    ["finalizer", (lead, text) => `try { ${lead} } finally { ${text} }`],
    ["finalizer and handler", (lead, text) => `try { ${lead} } catch { n += 1; } finally { ${text} }`],
    ["handler around a finalizer", (lead, text) => `try { try { ${lead} } finally { n += 1; } } catch { ${text} }`],
    ["handler of a return", (lead, text) => `try { ${lead} return 8; } catch { ${text} }`],
    [
        "finalizer of a return",
        (lead, text) => `try { try { ${lead} return 8; } finally { ${text} } } catch { n += 2; }`,
    ],
    ["handler of a handler", (lead, text) => `try { ${lead} } catch { try { fails(); } catch { ${text} } }`],
    [
        "handler in a loop",
        (lead, text) => `for (let i: int32 = 0; i < 2; i += 1) { try { ${lead} } catch { ${text} } }`,
    ],
];

// What they do. `before` and `after` stand around the region.
const does = [
    { name: "nothing", text: "" },
    { name: "throw", text: 'throw new Error("again");' },
    { name: "call that fails", text: "fails();" },
    { name: "call that cannot fail", text: "p.look();" },
    { name: "failed release", text: "late();" },
    { name: "error that is caught", text: "try { fails(); } catch { n += 3; }" },
    { name: "error of a release that is caught", text: "try { late(); } catch { n += 3; }" },
    { name: "throw behind a further release", text: 'try { late(); } catch { throw new Error("again"); }' },
    { name: "return", text: "return 5;" },
    { name: "fault of a number", text: "n = 4 / z;" },
    { name: "index", text: "n = numbers[z + 4];", before: "const numbers: int32[] = [1];" },
    { name: "move", text: "take(move(p));" },
    { name: "move and a use", text: "take(move(p));", after: "p.look();" },
    { name: "move and a return", text: "take(move(p)); return 5;", after: "p.look();" },
    { name: "store", text: "p = new R(3);" },
    { name: "store and a use", text: "p = new R(3);", after: "p.look();" },
    { name: "part taken out", text: "take(move(w.a));", before: "let w = new Pair();" },
    { name: "part taken out and put back", text: "take(move(w.a)); w.a = new R(4);", before: "let w = new Pair();" },
    { name: "elements", text: "rs.clear();", before: "let rs: R[] = [new R(3), new R(4)];" },
    { name: "finished", text: "move(k).end();", before: "const k = new Ticket();", after: "move(k).end();" },
    {
        name: "finished and a return",
        text: "move(k).end(); return 5;",
        before: "const k = new Ticket();",
        after: "move(k).end();",
    },
    { name: "not finished", text: "return 5;", before: "const k = new Ticket();", after: "move(k).end();" },
    {
        name: "error before the end",
        text: 'throw new Error("again");',
        before: "const k = new Ticket();",
        after: "move(k).end();",
    },
    {
        name: "loan of a place that ends",
        text: "r = new Lent(new R(4));",
        before: "let r = new Lent(p);",
        after: "const d = r.see();",
    },
    {
        name: "loan of another place",
        text: "r = new Lent(q);",
        before: "let r = new Lent(p);",
        after: "q = new R(4); const d = r.see();",
    },
    {
        name: "store under a loan",
        text: "p = new R(3);",
        before: "const r = new Lent(p);",
        after: "const d = r.see();",
    },
    {
        name: "call that replaces under a loan",
        text: "swap(p);",
        more: "function swap(r: mut<R>): void { r = new R(7); }",
        before: "const r = new Lent(p);",
        after: "const d = r.see();",
    },
    { name: "arrow that fails", text: "go();", before: 'const go = (): void => { throw new Error("again"); };' },
    { name: "arrow that captures", text: "const go = (): void => { p.look(); }; go();" },
    { name: "function of the caller", text: "f();", inputs: "f: () => void", given: "() => { }" },
    {
        name: "function of the caller that fails",
        text: "f();",
        inputs: "f: () => void",
        given: '() => { throw new Error("again"); }',
    },
    { name: "input replaced", text: "x = new R(9);", inputs: "x: mut<R>", given: "other" },
    { name: "loan kept", text: "c = new Lent(x);", inputs: "c: mut<Lent>, x: R", given: "lent, other" },
    {
        name: "refused instance",
        text: "n = at<5>([1, 2]);",
        more: "function at<N extends comptime<uint32>>(a: int32[2]): int32 { return a[N]; }",
    },
    {
        name: "failed evaluation",
        text: "n = comptime(boom());",
        more: 'function boom(): int32 { throw new Error("a"); }',
    },
    {
        name: "evaluation",
        text: "n = comptime(three());",
        more: "function three(): int32 { try { fails(); } catch { return 3; } return 4; }",
    },
    { name: "thread of the program", text: "tied();", native: true },
    { name: "any thread", text: "free();", native: true },
    {
        name: "function kept by the library",
        text: "keep(move(g));",
        inputs: "g: owned<() => void>",
        given: "move(own)",
        native: true,
    },
    { name: "wait", text: "await tick();", waits: true },
    {
        name: "wait under a loan",
        text: "await tick();",
        before: "const r = new Lent(p);",
        after: "const d = r.see();",
        waits: true,
    },
    {
        name: "wait with a ticket",
        text: "await tick();",
        before: "const k = new Ticket();",
        after: "move(k).end();",
        waits: true,
    },
];

// Who runs it. `call` is the call of the function, and `body` its statements. A method has what it needs in the object.
const callers = [
    { name: "result", run: (call, prefix, use) => `code = ${use(prefix + call)};` },
    { name: "owner of the caller", run: (call, prefix, use) => `const mine = new R(8); code = ${use(prefix + call)};` },
    {
        name: "ticket of the caller",
        run: (call, prefix, use) => `const ticket = new Ticket(); code = ${use(prefix + call)}; move(ticket).end();`,
    },
    {
        name: "handler of the caller",
        run: (call, prefix, use) =>
            `const mine = new R(8); try { code = ${use(prefix + call)}; } catch { throw new Error("later"); }`,
    },
    {
        name: "function between",
        between: true,
        run: (call, prefix, use) =>
            `const ticket = new Ticket(); try { code = ${use(prefix + call)}; } finally { move(ticket).end(); }`,
    },
    { name: "cleanup method", hook: true },
    { name: "arrow", arrow: true },
    { name: "method for another thread", thread: true },
];

// The function gives a number, or an owner.
const owner = text =>
    text
        .replaceAll("return 8;", "return new R(6);")
        .replaceAll("return 5;", "return new R(7);")
        .replaceAll("return n;", "return new R(4);");
const number = text => text.replaceAll("const r = new R(6); ", "");

function text(lead, { place, what, caller, owned, finalizer }, fixture) {
    const { inputs = "", given = "", before = "", after = "", more = "", waits = false } = what;
    const kind = waits ? "async " : "",
        prefix = waits ? "await " : "",
        type = owned ? "R" : "int32",
        result = waits ? `Task<${type}>` : type;
    const give = owned ? owner : number,
        use = call => (owned ? `look(${call})` : call);
    const body = finalizer ? what.text.replace(/\breturn\b[^;]*;/g, 'throw new Error("again");') : what.text;
    const steps = give(
        `let n: int32 = 1; const z = zero - zero; let p = new R(1); let q = new R(2); ${before} ${place(lead, body)} ${after} return n;`,
    );
    const parts = [what.native ? 'import { free, keep, tied } from "native";' : "", head(fixture), more];
    const list = `zero: int32${inputs === "" ? "" : `, ${inputs}`}`,
        values = `2${given === "" ? "" : `, ${given}`}`;
    const main = body =>
        `export ${kind}function run(): ${waits ? "Task<string>" : "string"} { let code: int32 = 0; try { let other = new R(9); let lent = new Lent(other); const own = (): void => { }; ${body} } catch { code += 90; } return \`\${history()} \${code}\`; }`;
    if (caller.hook) {
        parts.push(`class Hook { @drop close(this: mut<Hook>): void { const code = ${use("work(2)")}; } }`);
        parts.push(`function work(${list}): ${result} { ${steps} }`, main("{ const h = new Hook(); } code = 1;"));
    } else if (caller.arrow) {
        parts.push(
            main(
                `const zero: int32 = 2; const work = (): ${type} => { ${steps} }; const ticket = new Ticket(); code = ${use("work()")}; move(ticket).end();`,
            ),
        );
    } else if (caller.thread) {
        parts.push(
            `class Sent { n: int32; constructor() { this.n = 1; } go(${list}): void { ${steps.replaceAll(/return [^;]*;/g, "return;").replace(/return;$/, "")} } }`,
            "function send<T extends Send>(t: T): void { }",
            "export function run(s: Sent): void { send(s); }",
        );
    } else {
        parts.push(`${kind}function work(${list}): ${result} { ${steps} }`);
        if (caller.between) {
            parts.push(
                `${kind}function between(${list}): ${result} { return ${prefix}work(zero${
                    inputs === ""
                        ? ""
                        : `, ${inputs
                              .split(", ")
                              .map(row => (row.includes("owned") ? `move(${row.split(":")[0]})` : row.split(":")[0]))
                              .join(", ")}`
                }); }`,
            );
        }
        parts.push(main(caller.run(`${caller.between ? "between" : "work"}(${values})`, prefix, use)));
    }
    return parts.join("\n");
}

// One of `every`: `{ name, released, thrown, native, runs }`. The statement that leads to the place is `lead`.
export function* programs(every = 1, from = 0, fixture) {
    let count = 0;
    for (const what of does) {
        for (const place of places) {
            for (const caller of callers) {
                for (const [name, lead, twin = thrown] of leads(fixture?.type)) {
                    for (const owned of [false, true]) {
                        if (
                            ((what.waits || what.inputs) && (caller.hook || caller.arrow)) ||
                            (what.waits && caller.thread)
                        ) {
                            continue;
                        }
                        // A cleanup method lets the error of a release out and no written one, so here the twins differ if the first error goes on.
                        if (caller.hook && place[0] === "finalizer") {
                            continue;
                        }
                        count += 1;
                        if (count % every !== from) {
                            continue;
                        }
                        const context = {
                            place: place[1],
                            what,
                            caller,
                            owned,
                            finalizer: ["finalizer", "finalizer and handler", "finalizer of a return"].includes(
                                place[0],
                            ),
                        };
                        yield {
                            name: [what.name, place[0], caller.name, name, owned ? "owner" : "number"].join(" / "),
                            native: what.native === true,
                            runs: !what.native && !caller.thread,
                            released: text(lead, context, fixture),
                            thrown: text(twin, context, fixture),
                        };
                    }
                }
            }
        }
    }
}
