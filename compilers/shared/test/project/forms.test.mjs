import * as api from "@tsonic/host";
import assert from "node:assert/strict";
import { test } from "node:test";

const text = "export function f(): int32 { return 1; }";

function add(project, module, logical, source, form = false) {
    (form ? api.addForm : api.addModule)(project, "app", module, Buffer.from(source));
    api.nameModule(project, logical, logical, "src/" + module);
}

// A library with the root p.t.ts, whose other rows `state` adds.
function check(state, modules = 10) {
    const project = api.createProject(false);
    api.limitSource(project, modules, 100000, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    api.addRoot(project, "app", "p.t.ts");
    state(project);
    const { issue, limit, diagnostics, assembly } = api.checkSource(project);
    const program = assembly?.program ?? null;
    return {
        program,
        issue: issue && [issue.code, issue.field],
        limit: limit && limit.dimension,
        codes: diagnostics?.map(row => row.code),
    };
}

test("a file for all targets needs a module with the same logical path", () => {
    assert.notEqual(
        check(project => {
            add(project, "p.t.ts", "p.ts", text);
            add(project, "p.ts", "p.ts", text, true);
        }).program,
        null,
    );
    // The order within a round does not matter.
    assert.notEqual(
        check(project => {
            add(project, "p.ts", "p.ts", text, true);
            add(project, "p.t.ts", "p.ts", text);
        }).program,
        null,
    );
    const other = check(project => {
        add(project, "p.t.ts", "p.ts", text);
        add(project, "q.ts", "q.ts", text, true);
    });
    assert.deepEqual(other.issue, ["IN10", "form"]);
    const second = check(project => {
        for (const name of ["p.ts", "o.ts"]) {
            add(project, name, "p.ts", text, true);
        }
        add(project, "p.t.ts", "p.ts", text);
    });
    assert.deepEqual(second.issue, ["IN10", "form"]);
});

test("a file for all targets is no module of the program", () => {
    const program =
        check(project => {
            add(project, "p.t.ts", "p.ts", text);
            add(project, "p.ts", "p.ts", text + " export const n: int32 = 1;", true);
        }).assembly?.program ?? null;
    assert.equal(program, null);
    const fitting = check(project => {
        add(project, "p.t.ts", "p.ts", text);
        add(project, "p.ts", "p.ts", "const n: int32 = 1; " + text, true);
    }).program;
    assert.deepEqual(
        api.programModules(fitting).map(row => row.module),
        ["p.t.ts"],
    );
    assert.notEqual(
        check(project => {
            add(project, "p.t.ts", "p.ts", text);
            add(project, "p.ts", "p.ts", text, true);
            api.addRoot(project, "app", "p.ts");
        }).issue,
        null,
    );
    // It counts for the limits.
    assert.equal(
        check(project => {
            add(project, "p.t.ts", "p.ts", text);
            add(project, "p.ts", "p.ts", text, true);
        }, 1).limit,
        "modules",
    );
});

test("only the file of the target uses a module for this target", () => {
    const own = 'import { g } from "./g.ts"; export function f(): int32 { return g(); }';
    const native = "export function g(): int32 { return 1; }";
    const accepted = check(project => {
        add(project, "p.t.ts", "p.ts", own);
        add(project, "p.ts", "p.ts", text, true);
        add(project, "g.t.ts", "g.ts", native);
        api.offerTarget(project, "app", "g.ts", false, "x");
        api.useTarget(project, "app", "p.t.ts", "x");
        api.useTarget(project, "app", "p.ts", "x");
        api.useTarget(project, "app", "p.ts", "y");
    });
    assert.notEqual(accepted.program, null);
    const refused = check(project => {
        add(project, "p.t.ts", "p.ts", "export type A = int32;");
        add(project, "g.t.ts", "g.ts", "export type A = int32;");
        add(project, "p.ts", "p.ts", 'import type { A as B } from "./g.ts"; export type A = B;', true);
        api.offerTarget(project, "app", "g.ts", false, "x");
        api.useTarget(project, "app", "p.t.ts", "x");
        api.useTarget(project, "app", "p.ts", "x");
        api.useTarget(project, "app", "p.ts", "y");
    });
    assert.deepEqual(refused.codes, ["LINK09"]);
});

function checkMembers(common, target, paths, claim = "", targetPrefix = "") {
    return check(project => {
        add(project, "p.t.ts", "p.ts", `${targetPrefix} export class Box { ${target} }`);
        const capabilities = claim === "" ? "" : 'import { Send, Sync } from "lang:capabilities";';
        add(
            project,
            "p.ts",
            "p.ts",
            `${capabilities} import type { Driver } from "./driver"; export class Box ${claim} { ${common} }`,
            true,
        );
        const wanted = api.wantedModules(project);
        assert.equal(wanted.state, paths.length === 0 ? "complete" : "open");
        assert.deepEqual(
            wanted.rows.map(row => row.path),
            paths,
        );
    });
}

test("a private constructor of a displaced class keeps its visibility without importing its input", () => {
    const hidden = "private constructor(driver: owned<Driver>) {}";
    const same = checkMembers(hidden, "private constructor() {}", []);
    assert.ok(same.program, JSON.stringify(same.codes));
    const implicit = checkMembers(hidden, "", []);
    assert.ok(implicit.codes.includes("LINK08"));
});

test("a private overload of a displaced constructor cannot collide with the visible constructor", () => {
    const result = checkMembers(
        "private constructor(driver: owned<Driver>) {} constructor() {}",
        "constructor() {}",
        [],
    );
    assert.ok(result.program, JSON.stringify(result.codes));
});

test("a private method of a displaced class does not import its signature", () => {
    const result = checkMembers("private use(driver: Driver): void {}", "", []);
    assert.ok(result.program, JSON.stringify(result.codes));
});

test("a public method still requires the type also named in a private constructor", () => {
    checkMembers("private constructor(driver: Driver) {} use(driver: Driver): void {}", "", ["driver.ts"]);
});

test("a displaced private field can use a type missing on the target", () => {
    const result = checkMembers(
        "private driver: Driver | null; constructor() { this.driver = null; }",
        "constructor() {}",
        [],
    );
    assert.ok(result.program, JSON.stringify(result.codes));
});

test("an omitted field does not hide a public field or a later method", () => {
    const fields = "private driver: Driver | null; value: int32; constructor() { this.driver = null; this.value = 1; }";
    const target = "value: int32; constructor() { this.value = 1; }";
    const result = checkMembers(fields + " read(): int32 { return this.value; }", target, []);
    assert.ok(result.codes.includes("LINK08"), JSON.stringify(result.codes));
    checkMembers("private driver: Driver; other: Driver; constructor() {}", "", ["driver.ts"]);
});

test("a displaced class with unavailable storage keeps each stated thread promise", () => {
    const hidden = "private driver: Driver | null; constructor() { this.driver = null; }";
    const prefix = 'import { ThreadBound } from "lang:capabilities"; class Local implements ThreadBound {}';
    const local = "private f: Local | null; constructor() { this.f = null; }";
    const unstated = checkMembers(hidden, local, [], "", prefix);
    assert.ok(unstated.program, JSON.stringify(unstated.codes));
    for (const capability of ["Send", "Sync"]) {
        const claim = "implements " + capability;
        const lost = checkMembers(hidden, local, [], claim, prefix);
        assert.ok(lost.codes.includes("LINK08"), JSON.stringify(lost.codes));
        const retained = checkMembers(hidden, "constructor() {}", [], claim);
        assert.ok(retained.program, JSON.stringify(retained.codes));
    }
});

test("a selected class still imports the type used only by its private field", () => {
    check(project => {
        add(
            project,
            "p.t.ts",
            "p.ts",
            'import type { Driver } from "./driver"; export class Box { private driver: Driver; }',
        );
        add(project, "p.ts", "p.ts", "export class Box {}", true);
        assert.deepEqual(
            api.wantedModules(project).rows.map(row => row.path),
            ["driver.ts"],
        );
    });
});

test("an omitted private field does not extend the preceding field or method type", () => {
    const before = "readonly port: int32;";
    const after = "read(): int32 { return this.port; }";
    const storage = "private source: Driver | null;";
    const constructor = "constructor() { this.port = 1; }";
    const target = [before, after, constructor].join(" ");
    for (const members of [
        [before, storage, after, constructor],
        [before, after, storage, constructor],
        [after, constructor, before, storage],
    ]) {
        const result = checkMembers(members.join(" "), target, []);
        assert.ok(result.program, JSON.stringify(result.codes));
    }
});
