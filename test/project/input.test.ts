import {
    Admitted, Check, Counter, ModuleId, ModuleKey, Problems, Reports, type SourceProject, addContract, addModule, addOperation,
    addParameter, addRoot, admitLimits, budgetWork,
    createProject, limitAnalysis, limitEvaluation, limitSource, mapModule, nameModule, requireCondition,
    requireObligation,
} from "../owners/client.mjs";
import { type Limits, type ModuleText, limit, projectOf, root } from "../fixtures/project.ts";
import { test } from "node:test";
import assert from "node:assert/strict";

const encoder = new TextEncoder();
const main: ModuleText = { key: root(), bytes: "export function main(): void {}" };
const wrongNumbers = [-1, 1.1, Infinity, NaN, 0x100000000];

// One round from the beginning. The project itself does not change.
function admit(project: SourceProject, problems: Problems) {
    const limits = admitLimits(project.input, problems);
    if (limits === null) return null;
    const admitted = new Admitted();
    return admitted.admit(project.input, problems, new Reports(limits, new Counter(budgetWork, limits.analysis.work))) ? admitted : null;
}

function accept(project: SourceProject) {
    const result = admit(project, new Problems());
    if (result === null) throw new Error("admission failed");
    return result.catalog;
}

function refused(project: SourceProject, problems = new Problems()) {
    assert.equal(admit(project, problems) === null, true);
    assert.equal(problems.stopped(), true);
    return problems;
}

function issueOf(project: SourceProject) {
    const { issue, limit } = refused(project).issue();
    if (issue === null || limit !== null) assert.fail("the input is not invalid");
    const check = Check.invalid(issue);
    assert.deepEqual([check.program, check.diagnostics.length, check.limit], [null, 0, null]);
    if (check.issue === null) assert.fail("no issue");
    return { ...check.issue };
}

function invalid(project: SourceProject, code: string, field: string, key: ModuleKey | null = null, path: string | null = null): void {
    assert.deepEqual(issueOf(project),
        { code, field, instance: key?.instance ?? null, module: key?.module ?? null, path });
}

function limitOf(problems: Problems) {
    const { issue, limit } = problems.issue();
    if (limit === null || issue !== null) assert.fail("no limit was reached");
    const check = Check.limited(limit);
    assert.deepEqual([check.program, check.diagnostics.length, check.issue], [null, 0, null]);
    if (check.limit === null) assert.fail("no limit");
    return { ...check.limit, trail: check.limit.trail.map(row => ({ ...row })) };
}

// A JavaScript caller can pass anything.
function wrong<Value>(value: unknown): Value { return value as Value; }

test("an application has one root, a library at least one, and both flags are truth values", () => {
    invalid(createProject(true, true), "IN01", "root");
    invalid(createProject(false, true), "IN01", "root");
    const two = projectOf([root(), root()], [main]);
    invalid(two, "IN01", "root");
    const application = createProject(true, true);
    for (const _ of [0, 1]) addRoot(application, "app", "entry");
    invalid(application, "IN01", "root");
    invalid(projectOf(new ModuleKey("", "entry"), [main]), "IN01", "root");
    invalid(projectOf([root(), new ModuleKey("app", "\ud800")], [main, main]), "IN01", "root");
    for (const flag of [0, 1, "", "false", null, {}]) {
        const prelude = createProject(true, wrong(flag));
        addRoot(prelude, "app", "entry");
        invalid(prelude, "IN01", "prelude");
        invalid(createProject(wrong(flag), true), "IN01", "root");
    }
});

test("a single root comes before the prelude and the limits, several roots after them and after the number of modules", () => {
    const make = (keys: readonly ModuleKey[], prelude: unknown) => {
        const project = createProject(false, wrong(prelude));
        for (const key of keys) addRoot(project, key.instance, key.module);
        addModule(project, "app", "entry", encoder.encode(""));
        return project;
    };
    const bad = new ModuleKey("", "entry");
    invalid(make([bad], 1), "IN01", "root");
    invalid(make([bad], true), "IN01", "root");
    invalid(make([root(), bad], 1), "IN01", "prelude");
    const several = make([root(), bad], true);
    invalid(several, "IN01", "limits");
    limit(several, { modules: wrong<number>("1") });
    invalid(several, "IN02", "modules");
    limit(several, { modules: 0 });
    assert.equal(limitOf(refused(several)).dimension, "modules");
    limit(several);
    invalid(several, "IN01", "root");
    addModule(several, "app", "other", encoder.encode(""));
    invalid(several, "IN01", "root");
    mapModule(several, "", "", "", "");
    invalid(several, "IN01", "root");
});

test("each group of limits is required and each limit is an unsigned number of 32 bits", () => {
    const make = () => { const project = createProject(true, true); addRoot(project, "app", "entry"); return project; };
    const none = make();
    invalid(none, "IN01", "limits");
    limitSource(none, 1, 1, 1, 1);
    invalid(none, "IN01", "limits");
    limitAnalysis(none, 1, 1, 1);
    invalid(none, "IN01", "evaluation");
    limitEvaluation(none, 1, 1, 1);
    invalid(none, "IN06", "root", root());
    addModule(none, "app", "entry", encoder.encode(""));
    assert.equal(accept(none).count(), 1);
    const fields = { modules: "modules", bytes: "bytes", nodes: "nodes", diagnostics: "diagnostics", depth: "depth", work: "work",
        instances: "instances", steps: "evaluationSteps", frames: "evaluationFrames", allocated: "evaluationBytes" };
    for (const amount of [...wrongNumbers, "1", null, undefined]) {
        for (const [name, field] of Object.entries(fields)) {
            const project = make();
            const limits: Limits = { [name]: wrong<number>(amount ?? {}) };
            limit(project, limits);
            invalid(project, "IN02", field);
        }
    }
});

test("the number of modules is checked before the modules", () => {
    const problems = refused(projectOf(root(), [{ key: new ModuleKey("", ""), bytes: "" }], { modules: 0, bytes: 10 }));
    assert.deepEqual(limitOf(problems), {
        kind: "budget", dimension: "modules", used: 0, requested: 1n, ceiling: 0, operation: "inventory",
        trail: [{ instance: null, module: null, start: null, end: null }],
    });
});

test("a wrong key of any module comes before a wrong path, and a path before the bytes", () => {
    const noKey = { ...main, key: new ModuleKey("", "entry") };
    const noPath = { ...main, logical: "" };
    const noDisplay = { ...main, logical: "a.ts", diagnostic: wrong<string>(3) };
    const noBytes = { ...main, bytes: wrong<string>([]) };
    invalid(projectOf(root(), [noBytes, noDisplay, noPath, noKey]), "IN03", "key");
    invalid(projectOf(root(), [noBytes, noDisplay, noPath]), "IN03", "logicalPath");
    invalid(projectOf(root(), [noBytes, noDisplay]), "IN03", "diagnosticPath");
    invalid(projectOf(root(), [noBytes]), "IN03", "utf8");
});

test("bytes are a view of memory that belongs to one thread and still exists", () => {
    const detached = new Uint8Array(4);
    structuredClone(detached, { transfer: [detached.buffer] });
    for (const bytes of [detached, new Uint8Array(new SharedArrayBuffer(4)), new Int8Array(4), [], null]) {
        const project = projectOf(root(), []);
        addModule(project, "app", "entry", wrong(bytes));
        invalid(project, "IN03", "utf8");
    }
});

test("two modules with one key are refused before a text is decoded, whatever their order", () => {
    const duplicate = new ModuleKey("app", "dup");
    const row = (key: ModuleKey, bytes: string | Uint8Array): ModuleText => ({ key, bytes });
    invalid(projectOf(root(), [row(duplicate, Uint8Array.of(0xff)), row(duplicate, "ok")]), "IN04", "key", duplicate);
    const other = new ModuleKey("b", "one");
    const rows = [row(duplicate, "x"), row(other, "x"), row(other, "x"), row(duplicate, "x")];
    for (const order of [rows, [...rows].reverse()]) {
        const problems = refused(projectOf(root(), order, { modules: 4, bytes: 20 }));
        assert.equal(problems.remainingBytes(), 20);
        invalid(projectOf(root(), order), "IN04", "key", duplicate);
    }
});

test("a text that is not UTF-8 is refused after the modules before it were paid", () => {
    const rows: ModuleText[] = [{ key: new ModuleKey("app", "a"), bytes: "ok" },
        { key: root(), bytes: Uint8Array.of(0xff), logical: "b.ts", diagnostic: "src/b.ts" }];
    const ample = refused(projectOf(root(), rows, { modules: 2, bytes: 10 }));
    assert.equal(ample.remainingBytes(), 7);
    invalid(projectOf(root(), rows), "IN05", "utf8", root(), "src/b.ts");
    const cut = refused(projectOf(root(), rows, { modules: 2, bytes: 1 }));
    assert.equal(cut.remainingBytes(), 1);
    refused(projectOf(root(), rows, { modules: 2, bytes: 10 }), cut);
    assert.equal(cut.remainingBytes(), 1);
    assert.deepEqual(limitOf(cut), {
        kind: "budget", dimension: "bytes", used: 0, requested: 2n, ceiling: 1, operation: "decode",
        trail: [{ instance: "app", module: "a", start: null, end: null }],
    });
});

test("a mapping needs an owner, a specifier and a key, and all are counted before one is read", () => {
    const make = (owner: string, specifier: string, instance: string, limits: Limits = {}) => {
        const project = projectOf(root(), [main], limits);
        mapModule(project, owner, specifier, instance, "entry");
        return project;
    };
    invalid(make("", "name", "app"), "IN08", "mappings");
    invalid(make("app", "", "app"), "IN08", "mappings");
    invalid(make("app", "name", ""), "IN08", "mappings");
    invalid(make("app", "name", wrong(null)), "IN08", "mappings");
    assert.equal(accept(make("app", "name", "app")).count(), 1);
    const refusal = limitOf(refused(make("", "", "", { work: 0 })));
    assert.deepEqual([refusal.dimension, refusal.requested, refusal.operation], ["work", 1n, "inventory"]);
});

const declared = "export declare function use(value: string): void;\nexport declare function end(): void;\n";
const second = declared.indexOf("export", 1);

interface Written {
    readonly key: ModuleKey;
    readonly revision: string;
    readonly text: string;
    readonly operation: (project: SourceProject) => void;
}

function contracted(change: Partial<Written> = {}, limits: Limits = {}): SourceProject {
    const project = projectOf(root(), [{ key: root(), bytes: declared }], limits);
    const { key, revision, text, operation } = { key: root(), revision: "1", text: declared, operation: () => {}, ...change };
    addContract(project, key.instance, key.module, revision, text);
    addOperation(project, 0, true, true, false);
    addParameter(project, "None", "Contents", true, "Retained");
    operation(project);
    return project;
}

test("a contract says for which module and text it was written", () => {
    assert.equal(accept(contracted()).count(), 1);
    for (const change of [{ key: new ModuleKey("app", "other") }, { key: new ModuleKey("", "entry") }, { revision: "" },
        { text: declared + " " }]) invalid(contracted(change), "IN09", "external", root());
});

test("the operations of a contract have offsets in the text that rise, and flags that are truth values", () => {
    assert.equal(accept(contracted({ operation: project => addOperation(project, second, false, false, true) })).count(), 1);
    for (const start of [0, declared.length, ...wrongNumbers]) {
        invalid(contracted({ operation: project => addOperation(project, start, false, false, false) }), "IN09", "external", root());
    }
    for (const position of [0, 1, 2]) {
        const flags = [true, true, true];
        flags[position] = wrong<boolean>(1);
        const [first = true, middle = true, last = true] = flags;
        invalid(contracted({ operation: project => addOperation(project, second, first, middle, last) }), "IN09", "external", root());
    }
    invalid(contracted({ operation: project => requireObligation(project, "") }), "IN09", "external", root());
    assert.equal(accept(contracted({ operation: project => requireObligation(project, "the file is open") })).count(), 1);
});

test("a parameter uses the known names, and an obligation belongs to the condition that needs one", () => {
    const parameters: [string, string, boolean, string][] = [["None", "None", false, "Never"], ["Contents", "Replace", true, "DuringCall"]];
    for (const row of parameters) {
        assert.equal(accept(contracted({ operation: project => addParameter(project, ...row) })).count(), 1);
        for (const position of [0, 1, 2, 3]) {
            const changed: [string, string, boolean, string] = [...row];
            changed[position] = wrong<never>("other");
            invalid(contracted({ operation: project => addParameter(project, ...changed) }), "IN09", "external", root());
        }
    }
    const conditions: [string, string | null, boolean][] = [["None", null, true], ["None", "x", false], ["ExcludeSignedMinimum", null, true],
        ["ExcludeSignedMinimum", "x", false], ["Residual", "x", true], ["Residual", "", false], ["Residual", null, false], ["other", null, false]];
    for (const [name, obligation, valid] of conditions) {
        const project = contracted({ operation: written => requireCondition(written, name, obligation) });
        if (valid) assert.equal(accept(project).count(), 1);
        else invalid(project, "IN09", "external", root());
    }
    invalid(contracted({ operation: project => {
        addParameter(project, "other", "None", false, "Never");
        requireCondition(project, "None", null);
    } }), "IN09", "external", root());
});

test("the operations and the parameters are paid before they are read", () => {
    const wrongRow = (project: SourceProject) => addParameter(project, "other", "None", false, "Never");
    for (const work of [0, 1, 2]) {
        assert.equal(limitOf(refused(contracted({ operation: wrongRow }, { work }))).dimension, "work");
    }
    invalid(contracted({ operation: wrongRow }, { work: 3 }), "IN09", "external", root());
});

test("what adds to the last row throws without one", () => {
    const project = createProject(true, true);
    assert.throws(() => nameModule(project, "a", "b"), /Nothing was added/);
    assert.throws(() => addContract(project, "app", "entry", "1", ""), /Nothing was added/);
    addModule(project, "app", "entry", encoder.encode(""));
    assert.throws(() => addOperation(project, 0, true, true, true), /no contract/);
    addContract(project, "app", "entry", "1", "");
    assert.throws(() => addParameter(project, "None", "None", false, "Never"), /Nothing was added/);
    addOperation(project, 0, true, true, true);
    assert.throws(() => requireCondition(project, "None", null));
});

test("a part of a buffer is decoded exactly and is not needed afterwards", () => {
    const content = "\u03b1\r\n\0z";
    const encoded = encoder.encode(content);
    const backing = new Uint8Array(encoded.length + 4).fill(0x7e);
    backing.set(encoded, 2);
    const bytes = backing.subarray(2, 2 + encoded.length);
    const admitted = accept(projectOf(root(), [{ key: root(), bytes, logical: "src/entry.ts", diagnostic: "entry.ts" }]));
    backing.fill(0x20);
    const stored = admitted.unit(new ModuleId(0));
    assert.equal(stored.key().compare(root()), 0);
    assert.deepEqual([stored.logicalPath(), stored.diagnosticPath(), stored.text().content()], ["src/entry.ts", "entry.ts", content]);
});

test("modules have the order of their keys, and both texts of a key count", () => {
    const first = new ModuleKey("a", "bc"), last = new ModuleKey("ab", "c");
    const catalog = accept(projectOf(first, [{ key: last, bytes: "x" }, { key: first, bytes: "x" }]));
    assert.equal(catalog.count(), 2);
    assert.deepEqual([0, 1].map(position => catalog.key(new ModuleId(position)).compare(first)), [0, 1]);
    assert.equal(catalog.key(new ModuleId(1)).compare(last), 0);
});

test("a root is found at the first, a middle and the last place, and one that is missing or repeated is refused", () => {
    const keys = [["a", "bc"], ["ab", "c"], ["b", "entry"], ["b", "z"], ["c", "entry"]].map(([instance = "", module = ""]) =>
        new ModuleKey(instance, module));
    const rows = keys.map((key, position) => ({ key, bytes: position === 2 ? "export function main( {" : "" })).reverse();
    for (const [position, key] of keys.entries()) {
        const admitted = admit(projectOf(key, rows), new Problems());
        assert.deepEqual([admitted?.roots.count(), admitted?.roots.at(0).position], [1, position]);
    }
    for (const missing of [new ModuleKey("a", "z"), new ModuleKey("a", "aa"), new ModuleKey("d", "entry")]) {
        invalid(projectOf(missing, rows), "IN06", "root", missing);
    }
    invalid(projectOf(root(), []), "IN06", "root", root());
    const [first = root(), second = root()] = keys;
    invalid(projectOf([first, second, first], rows), "IN07", "root", first);
});
