import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { selection } from "./readings.mjs";

// Read only selected statement events. A completion must name entry or installation
// in its own context, never a replacement, its operands or a later method call.
function installationMarks(api, body, conditional = false) {
    const marks = [];
    function visit(id) {
        const { kind, events } = api.textStatement(body, id);
        const tag = api.variantStatement(kind);
        const row = kind.value;
        const install = tag === "Store" || tag === "Update" ? row.install : null;
        const entry = id.position === body.root.position ? row.enter : null;
        for (const event of events) {
            const value = event.outcomes.value;
            const paths = Array.isArray(value) ? value : [value];
            for (const path of paths) {
                assert.equal(typeof path.completesReceiver, "boolean");
                assert.equal(typeof path.conditionalReceiver, "boolean");
                assert.ok(!path.conditionalReceiver || path.completesReceiver);
            }
            const answers = paths.map(path => (conditional ? path.conditionalReceiver : path.completesReceiver));
            if (event.point.phase === install?.phase || event.point.phase === entry?.phase) {
                assert.deepEqual(event.point, install ?? entry);
                marks.push(answers.sort());
            } else {
                assert.ok(answers.every(answer => !answer));
            }
        }
        if (tag === "Sequence") {
            row.children.forEach(visit);
        } else if (tag === "Branch") {
            visit(row.yes);
            if (row.no !== null) {
                visit(row.no);
            }
        } else if (tag === "Loop") {
            visit(row.body);
        } else if (tag === "Protected") {
            visit(row.body);
            if (row.handler !== null) {
                visit(row.handler.body);
            }
            if (row.finalizer !== null) {
                visit(row.finalizer);
            }
        }
    }
    visit(body.root);
    return marks;
}

export async function receiverCompletion(api) {
    const clone = await readFile(
        "test/cases/corpus/closures/callbacks/persistent/function-keeps-view-only-run.ts",
        "utf8",
    );
    const returned = selection(api, { library: true, source: clone }, "run");
    assert.deepEqual(installationMarks(api, api.textMethod(returned, "constructor", null)), [[false], [true]]);
    assert.deepEqual(installationMarks(api, api.textBody(returned, "s", null)), [[false]]);
    const both = await readFile(
        "test/cases/corpus/classes/constructor-access/changing-method-on-both-paths.ts",
        "utf8",
    );
    const selected = selection(api, { library: true, source: both }, "f");
    assert.deepEqual(installationMarks(api, api.textMethod(selected, "constructor", null)), [
        [false],
        [false],
        [true],
        [true],
    ]);
    assert.deepEqual(installationMarks(api, api.textMethod(selected, "add", null)), [[false], [false]]);
    assert.deepEqual(installationMarks(api, api.textBody(selected, "f", null)), [[false]]);

    function check(fields, writes, expected) {
        const source = `
            class A { ${fields} constructor(b: boolean) { ${writes} } }
            export function f(b: boolean): A { return new A(b); }
        `;
        const program = selection(api, { library: true, source }, "f");
        const constructor = api.textMethod(program, "constructor", null);
        assert.deepEqual(installationMarks(api, constructor), expected, writes);
    }
    check("", "", [[true]]);
    const fields = "n: int32; m: int32;";
    check(fields, "this.m = 0; if (b) { this.n = 1; } this.n = 2; this.m = 3;", [
        [false],
        [false],
        [true],
        [true],
        [false],
    ]);
    check(fields, "this.n = 0; if (b) { this.m = 1; } else { this.m = 2; } this.n += 3;", [
        [false],
        [false],
        [true],
        [true],
        [false],
    ]);
    check(fields, "this.n = 0; while (b) { this.m = 1; if (this.m > 1) { break; } } this.m = 2;", [
        [false],
        [false],
        [true],
        [true],
    ]);
    check(fields, `this.n = 0; try { if (b) { this.m = 1; throw new Error("stop"); } } finally { this.m = 2; }`, [
        [false],
        [false],
        [true],
        [false, true],
    ]);
    check(fields, `this.n = 0; try { if (b) { throw new Error("stop"); } this.m = 1; } catch (e) { this.m = 2; }`, [
        [false],
        [false],
        [true],
        [true],
    ]);
}

export function receiverReplacement(api) {
    const generic = `
        class Box<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
        export function f(): Box<int32> { return new Box<int32>(1); }
    `;
    const box = selection(api, { library: true, source: generic }, "f");
    assert.deepEqual(installationMarks(api, api.textMethod(box, "constructor", null)), [[false], [true]]);

    for (const incoming of ["started(pending(false))", "b ? started(pending(false)) : started(pending(true))"]) {
        checkPendingReplacement(api, incoming);
    }
}

function checkPendingReplacement(api, incoming) {
    const source = `import { started } from "./boundary";
        function* pending(fail: owned<boolean>): Sequence<int32> {
            try { yield 1; } finally { if (fail) { throw new Error("old"); } }
        }
        class A {
            n: int32; d: Sequence<int32>;
            constructor(b: boolean) {
                this.n = 0;
                if (b) { this.d = started(pending(b)); }
                this.d = ${incoming};
            }
        }
        export function f(b: boolean): A { return new A(b); }
    `;
    const program = selection(api, { library: true, boundary: true, source }, "f");
    const body = api.textMethod(program, "constructor", null);
    assert.deepEqual(installationMarks(api, body), [[false], [false], [true], [true]]);
    assert.deepEqual(installationMarks(api, body, true), [[false], [false], [false], [true]]);
    const children = api.textStatement(body, body.root).kind.value.children;
    const last = api.textStatement(body, children.at(-1));
    const replacement = last.events.find(event => event.point.phase === last.kind.value.replace.phase);
    const key = replacement.outcomes.value.replacement;
    const plan = api.textFullCleanup(body);
    assert.deepEqual(plan.entries[key.position].install.at, last.kind.value.install);
    assert.ok(last.kind.value.value.save);
    assert.deepEqual(plan.entries[key.position].install.source.value, last.kind.value.value.save);
    // Success and failure of the old end share the same completing installation.
    const writes = plan.generals
        .flatMap(group => group.steps)
        .filter(step => {
            const work = step.value.work;
            return work && api.variantWork(work) === "Install" && work.value.entry.position === key.position;
        });
    assert.equal(writes.length, 2);
}

export function mixedReceivers(api) {
    function check(fields, writes, expected) {
        const source = `
            class C {
                ${fields}
                constructor(b: boolean) { ${writes} }
                bump(this: mut<C>): void { this.n += 1; }
            }
            export function run(b: boolean): C { return new C(b); }
        `;
        const selected = selection(api, { library: true, source }, "run");
        const body = api.textMethod(selected, "constructor", null);
        assert.deepEqual(installationMarks(api, body, true), expected, writes);
    }
    const one = "n: int32;";
    check(one, "if (b) { this.n = 1; this.bump(); } this.n = 2;", [[false], [false], [true]]);
    check(one, "if (b) { this.n = 1; } else { this.n = 0; } this.n = 2;", [[false], [false], [false], [false]]);
    check(one, "while (b) { this.n = 1; if (this.n > 1) break; } this.n = 2;", [[false], [true], [true]]);
    check(one, 'try { if (b) { this.n = 1; throw new Error("stop"); } } finally { this.n = 2; }', [
        [false],
        [false],
        [false, false],
    ]);
    check("n: int32; m: int32;", "if (b) { this.n = 1; } this.n = 2; this.m = 3;", [
        [false],
        [false],
        [false],
        [false],
    ]);
}
