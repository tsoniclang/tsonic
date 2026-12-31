import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { build } from "../../../cases/current.mjs";
import { projectOf } from "../../../cases/read.mjs";
import { checked, selection } from "../readings.mjs";

export function frameCircles(api) {
    const source = `
        async function down(n: int32): Task<int32> {
            if (n === 0) return 0;
            return (await down(n - 1)) + 1;
        }
        async function left(n: owned<int32>): Task<int32> {
            let result = 0;
            for (let i = 0; i < n; i += 1) {
                result = await right(i);
            }
            return result;
        }
        async function right(n: int32): Task<int32> { return await left(n); }
        export async function read(n: owned<int32>): Task<int32> {
            return (await down(n)) + (await right(n));
        }
    `;
    const selected = selection(api, { library: true, source }, "read");
    const circle = name => api.selectedCircle(selected, api.textBody(selected, name, null).number);
    assert.notEqual(circle("down"), null);
    assert.notEqual(circle("left"), null);
    assert.equal(circle("left"), circle("right"));
    assert.notEqual(circle("down"), circle("right"));
    assert.equal(circle("read"), null);
}

function boundary(api, body) {
    assert.equal(api.variantForm(body.form), "Task");
    return body.form.value.prefix;
}

function beforeWait(api, body) {
    const prefix = boundary(api, body);
    assert.ok(body.canSuspend);
    assert.ok(prefix);
    assert.equal(api.variantTaskPrefix(prefix), "Point");
    const point = prefix.value;
    assert.equal(api.variantOccurrence(point.node), "ExpressionRef");
    const wait = api.textExpression(body, point.node.value);
    assert.equal(api.variantExpression(wait.kind), "Wait");
    assert.deepEqual(point, wait.kind.value.waiting.point);
    assert.equal(api.phaseName(wait.events[point.phase].phase), "Suspend");
    return wait.kind.value;
}

const declarations = `
    import { later } from "./turn";
    class Pair {
        x: int32; y: int32; flag: boolean;
        constructor(n: int32) { this.x = n; this.y = 2; this.flag = false; }
    }
    function note(x: int32): void {}
    function f(a: int32, b: int32, c: int32): int32 { return a+b+c; }
    function g(p: Pair): int32 { return p.x; }
    async function h(): Task<int32> { await later(); return 1; }
    function k(): int32 { return 2; }
`;

export function taskPrefixes(api) {
    const program = code => ({
        library: true,
        turn: true,
        source: declarations + `export async function read(p: Pair, flag: boolean): Task<int32> { ${code} }`,
    });
    const read = code => api.textBody(selection(api, program(code), "read"), "read", null);
    const nested = read("return f(g(p), await h(), k());");
    const returned = nested.rows.statements.find(s => api.variantStatement(s.kind) === "ReturnValue");
    const call = api.textExpression(nested, returned.kind.value.value.expression).kind.value;
    const second = api.textExpression(nested, call.inputs[1].expression).kind;
    assert.equal(api.variantExpression(second), "Wait");
    assert.deepEqual(beforeWait(api, nested).task, second.value.task);
    assert.equal(api.variantExpression(api.textExpression(nested, second.value.task.expression).kind), "Call");

    for (const [control, kind] of [
        ["if (flag) await later();", "Branch"],
        ["switch (n) { case 1: await later(); default: k(); }", "Choose"],
        ["for (const i of [1, 2]) { await later(); note(i); }", "Traversal"],
        ["while (flag) { await later(); break; }", "Loop"],
        ["try { await later(); } finally { k(); }", "Protected"],
    ]) {
        const body = read(`const n = p.x; ${control} return n;`);
        const prefix = boundary(api, body);
        assert.ok(prefix, kind);
        assert.equal(api.variantTaskPrefix(prefix), "StatementRef");
        const children = api.textStatement(body, body.root).kind.value.children;
        assert.deepEqual(prefix.value, children[1]);
        assert.equal(api.variantStatement(api.textStatement(body, prefix.value).kind), kind);
    }
    const copied = read("const n = p.x; await later(); if (flag) return n; return 0;");
    assert.equal(copied.signature.homes.length, 1);
    beforeWait(api, copied);
    for (const whole of [
        `if (p.x < 0) { return 0; }
        for (let i = 0; i < 3; i += 1) { note(p.y); }
        const saved = p.flag && p.x > 3;
        await later(); return saved ? 1 : 2;`,
        "for (let i = 0; i < 3; i += 1) { note(p.y); } await later(); return 0;",
        "try { note(p.x); } finally { note(p.y); } await later(); return 0;",
        "const n = p.x; const b = flag ? 1 : 2; await later(); return n+b;",
        "switch (p.x) { case 1: note(p.y); default: note(p.x); } await later(); return 0;",
        "for (const i of [1, 2]) { note(p.y + i); } await later(); return 0;",
    ]) {
        beforeWait(api, read(whole));
    }
    const decision = read("const n = p.x; return flag ? await h() : n;");
    const point = boundary(api, decision).value;
    assert.equal(api.phaseName(api.textExpression(decision, point.node.value).events[point.phase].phase), "Test");
    assert.equal(boundary(api, read("if (p.x < 0) await later(); return 0;")), null);
    assert.equal(boundary(api, read("return p.x;")), null);
    assert.equal(boundary(api, read("if (flag) { await later(); return 0; } return p.x;")), null);
    assert.equal(
        boundary(api, read("const q: borrow<Pair> = p; if (flag) { await later(); return 0; } return q.x;")),
        null,
    );

    // A use on the actual resumed path fails verification before selection.
    const project = projectOf({ ...program("await later(); return p.x;"), ambient: { app: ["lang:all"] } });
    const result = api.checkSource(build(api, project));
    assert.deepEqual(
        result.diagnostics.map(d => d.code),
        ["SUSPEND03"],
    );
    assert.equal(result.assembly, null);
}

export async function prefixCases(api) {
    const fixture = async (name, entry = "run", boundary = false) => {
        const source = await readFile("test/cases/corpus/concurrency/" + name + ".ts", "utf8");
        return selection(api, { library: true, turn: true, source, boundary }, entry);
    };
    for (const name of ["it-is-read-before", "they-run-at-the-same-time"]) {
        const source = await readFile("test/cases/corpus/concurrency/async/arrows/" + name + ".ts", "utf8");
        const assembly = checked(api, { library: true, turn: true, source });
        const selected = api.textSelection(assembly, "run");
        const tasks = [];
        for (const { number, device } of api.readings(assembly, selected)) {
            const body = api.readingBody(selected, number, device);
            if (api.variantBody(body.id) === "Closure" && api.variantForm(body.form) === "Task") {
                tasks.push(body);
            }
        }
        assert.equal(tasks.length, 1);
        beforeWait(api, tasks[0]);
    }
    const token = await fixture(
        "sequences/close-at-yield/borrowed-prefix-movable-state-and-task-failures",
        "read",
        true,
    );
    beforeWait(api, api.textBody(token, "read", null));
    const source = await readFile("test/cases/corpus/functions/arguments/entry/given-before-a-change.ts", "utf8");
    const record = selection(api, { library: true, source }, "waits");
    const text = await fixture("inputs/own-inputs/independent-inputs");
    for (const body of [api.textBody(record, "long", null), api.textBody(text, "read", null)]) {
        assert.equal(body.signature.homes.length, 2);
        beforeWait(api, body);
    }
    const method = await fixture("waiting/suspend/task-and-sequence-returned-by-methods");
    beforeWait(api, api.textMethod(method, "read", null));
    for (const name of ["loans/use-a-borrowed-input-in-the-prefix", "suspension/loan-ends-before-wait"]) {
        const selected = await fixture("waiting/" + name);
        beforeWait(api, api.textBody(selected, "read", null));
    }
}

export function frameStores(api) {
    const types = `
        import { later } from "./turn";
        class B {
            items: string[];
            constructor(items: owned<string[]>) { this.items = move(items); }
        }
        class F {
            b: B;
            constructor(b: owned<B>) { this.b = move(b); }
        }
        function size(x: owned<B>): uint32 { return 1; }
    `;
    const replacement = 'x.b = new B(["f"]);';
    const branch = "if (when) { n = size(move(x.b)); }";
    for (const [expected, code] of [
        ["guard", branch + replacement],
        ["vacant", "n = size(move(x.b));" + replacement],
        ["occupied", replacement],
        ["guard", `let trips: uint32 = 0; while (trips < 2) { ${branch} ${replacement} trips += 1; }`],
    ]) {
        const source =
            types +
            `export async function f(x: owned<F>, when: boolean): Task<uint32> {
            let n: uint32 = 0;
            await later();
            ${code}
            return n;
        }`;
        const assembly = checked(api, { library: true, turn: true, source });
        for (const explicit of [false, true]) {
            const selected = explicit ? api.frameSelection(assembly, "f") : api.textSelection(assembly, "f");
            const body = api.textBody(selected, "f", null);
            const stores = body.rows.statements.filter(
                row =>
                    api.variantStatement(row.kind) === "Store" &&
                    api.variantExpression(api.textExpression(body, row.kind.value.place.expression).kind) ===
                        "Projection",
            );
            assert.equal(stores.length, 1, code);
            const row = stores[0];
            const kind = row.kind.value;
            const prior = row.events[kind.replace.phase].frameOccupancy;
            assert.equal(api.frameState(prior), explicit ? expected : "none", code);
            assert.deepEqual(row.events[kind.install.phase].frameOccupancy, prior, code);
            const key = api.eventAt(row.events[kind.replace.phase], 0).replacement;
            for (const projection of [api.textCleanup, api.textFullCleanup]) {
                const plan = projection(body);
                const install = plan.entries[key.position].install;
                assert.deepEqual(install.at, kind.install, code);
                assert.deepEqual(install.frameOccupancy, prior, code);
                const initial = plan.regions.flatMap(region => region?.initial ?? []);
                const changes = [
                    ...plan.entries.flatMap(entry => entry.changes),
                    ...plan.generals.flatMap(plan => plan.steps.flatMap(step => step.value.before ?? [])),
                    ...plan.regions.flatMap(region => region?.form.value.ends?.flatMap(end => end.before) ?? []),
                ];
                if (expected !== "guard") {
                    assert.equal(install.occupied, expected === "occupied", code);
                    // A retained physical end can independently need a guard.
                    if (projection === api.textCleanup) {
                        assert.deepEqual(initial, [], code);
                        assert.deepEqual(changes, [], code);
                    }
                    continue;
                }
                const saved = install.occupied;
                if (explicit) {
                    assert.deepEqual(saved, prior.value, code);
                }
                const same = guard =>
                    guard.position === saved.position && guard.scope.position === saved.scope.position;
                assert.ok(plan.entries[key.position].sample.some(same), code);
                const flags = initial.filter(item => same(item.guard));
                assert.equal(flags.length, 1, code);
                assert.equal(flags[0].value, true, code);
                const writes = changes.filter(change => same(change.guard));
                assert.ok(
                    writes.some(change => !change.value),
                    code,
                );
                if (code.includes("while")) {
                    assert.ok(
                        writes.some(change => change.value),
                        code,
                    );
                }
            }
        }
    }
}
