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
    const { issue, limit, diagnostics, program } = api.checkSource(project);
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
    const { program } = check(project => {
        add(project, "p.t.ts", "p.ts", text);
        add(project, "p.ts", "p.ts", text + " export const n: int32 = 1;", true);
    });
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
