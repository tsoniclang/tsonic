import assert from "node:assert/strict";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";

// Keep load's result alive across a second fallible call. Reversing the
// parent's inputs or its handoff changes an observable cleanup path.
export const fileClass = `
    import { drop } from "lang:classes";
    import { started } from "./boundary";
    function* pending(): Sequence<int32> {
        try { yield 1; }
        finally { throw new Error("close"); }
    }
    class File {
        n: int32;
        constructor(n: int32) { this.n = n; }
        @drop close(this: mut<File>): void {
            if (this.n === 2) { const items = started(pending()); }
        }
    }
`;

export const nested =
    fileClass +
    `    function load(a: int32): File {
        if (a === 0) throw new Error("load");
        return new File(a);
    }
    function parse(b: int32): int32 {
        if (b === 0) throw new Error("parse");
        return b;
    }
    function save(f: owned<File>, n: owned<int32>): int32 {
        if (n === 1) throw new Error("save");
        return f.n;
    }
    export function run(a: int32, b: int32): int32 {
        return save(load(a), parse(b));
    }
`;

function outer(structure) {
    const calls = structure.expressions
        .map(row => row.kind.value)
        .filter(kind => kind.handoff && kind.inputs?.length === 2);
    assert.equal(calls.length, 1, "one two-argument call");
    return calls[0];
}

export const damageCases = {
    "a missing link"(rows) {
        assert.ok(rows.links.pop());
    },
    "a duplicate link"(rows) {
        assert.ok(rows.links.length > 1);
        rows.links[1] = structuredClone(rows.links[0]);
    },
    "a gapped ordinal"(rows) {
        rows.links[0].position++;
    },
    "a stale link owner"(rows) {
        const link = structuredClone(rows.links[0]);
        link.point.node.value.owner.serial++;
        rows.links[0] = link;
    },
    "a foreign child"(rows) {
        const call = outer(rows);
        const first = structuredClone(call.inputs[0]);
        first.expression.owner.serial++;
        call.inputs[0] = first;
    },
    "a repeated occurrence"(rows) {
        const { inputs } = outer(rows);
        inputs[1].expression = structuredClone(inputs[0].expression);
    },
    "a changed argument order"(rows) {
        outer(rows).inputs.reverse();
    },
    "a reversed handoff"(rows) {
        const call = outer(rows);
        [call.handoff, call.invoke] = [call.invoke, call.handoff];
    },
    "an early argument transfer"(rows) {
        const call = outer(rows);
        call.inputs[0].take = structuredClone(call.invoke);
    },
    "a missing failure context"(_, facts) {
        const starts = facts.starts.rows;
        const failed = starts.findIndex(start => start.site.value.way?.label === "failed");
        assert.ok(failed >= 0, "a failed exit from the checked calls");
        const completed = starts.find(start => start.site.value.way?.label === "completed");
        assert.ok(completed, "normal exit");
        starts[failed] = structuredClone(completed);
    },
};

export function rejectDamaged(api, damage) {
    const project = projectOf({ library: true, boundary: true, source: nested, ambient: { app: ["lang:all"] } });
    const result = api.checkSource(build(api, project));
    assert.deepEqual(result.diagnostics, []);
    assert.ok(result.assembly);
    assert.equal(api.libraryEntries(result.assembly), 1);
    // Each subtest owns a freshly checked assembly. Cloning the whole project
    // would strip the platform name table's private state from driver types.
    const assembly = result.assembly;
    assert.equal(api.publicationIssue(assembly), null, "unmodified proof");
    damage(api.entryStructure(assembly), api.entryCode(assembly).facts);
    const issue = api.publicationIssue(assembly);
    assert.ok(issue, "damaged body was published");
    assert.ok(issue.site, "missing location");
    assert.ok(issue.reason.length > 0, "missing reason");
}

// A named move acquires the value before Observe. Remove that acquisition
// from the typed site while retaining the noncopyable place and its type.
export function missingAccess(api) {
    const source = `
        class Item { n: int32; constructor(n: int32) { this.n = n; } }
        export function run(a: owned<Item>): int32 {
            const items = [move(a)];
            return items[0].n;
        }
    `;
    const project = projectOf({ library: true, source, ambient: { app: ["lang:all"] } });
    const result = api.checkSource(build(api, project));
    assert.deepEqual(result.diagnostics, []);
    const assembly = result.assembly;
    assert.equal(api.publicationIssue(assembly), null);
    const rows = api.entryStructure(assembly).expressions;
    // The list assembles at Complete. Give the load a wrong phase independently of list assembly.
    const install = api.installPhase();
    assert.equal(api.phaseName(install), "Install");
    const read = rows.find(row => api.phaseName(row.site.phases[0]) === "Acquire");
    assert.ok(read);
    assert.equal(read.kind.value.acquire.phase, 0);
    read.site.phases[0] = install;
    assert.equal(api.publicationIssue(assembly)?.reason, "Unmatched body operands at selection");
    read.kind.value.acquire = null;
    const issue = api.publicationIssue(assembly);
    assert.equal(issue?.reason, "Missing verified operand access");
    assert.equal(source.slice(issue.site.start, issue.site.end), "move(a)");
}
