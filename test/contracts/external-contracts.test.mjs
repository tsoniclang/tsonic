import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, ExternalModule, ExternalOperation, ExternalParameter, Invalid, ModuleKey, ProjectRoot,
    Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { generous, good, root } from "../fixtures/consumer.ts";

const text = "export declare function a(x: boolean): void;\nexport declare function b(): void;\n" + good;
const second = text.indexOf("export declare function b");
const plain = { normal: "None", failure: "None", retained: false, callback: "Never", condition: "None", obligation: null };
const quiet = { start: 0, parameters: [plain], failure: "Never", affinity: "Independent", reentrant: false, obligation: null };
const last = { ...quiet, start: second, parameters: [] };

function parameter(p) {
    return new ExternalParameter(p.normal, p.failure, p.retained, p.callback, p.condition, p.obligation);
}

function operation(o) {
    return new ExternalOperation(o.start, o.parameters.map(parameter), o.failure, o.affinity, o.reentrant, o.obligation);
}

function attach({ key = root(), revision = "r1", source = text, operations = [quiet, last] } = {}) {
    const module = new ExternalModule(key, revision, source, operations.map(operation));
    const unit = new SourceInput(root(), "entry.ts", "src/entry.ts", new TextEncoder().encode(text), module);
    return checkSource(new SourceProject(ProjectRoot.application(root()), [unit], [], generous, true));
}

function invalid(contract) {
    const outcome = attach(contract);
    assert.equal(outcome.kind(), Invalid);
    const issue = outcome.inputIssues().at(0);
    assert.deepEqual([issue.code(), issue.field(), issue.key().module()], ["IN09", "external", "entry"]);
}

function first(change) { return { operations: [{ ...quiet, ...change }, last] }; }
function input(change) { return first({ parameters: [{ ...plain, ...change }] }); }

test("a contract belongs to one module, one text and one revision", () => {
    assert.equal(attach().kind(), Accepted);
    invalid({ key: new ModuleKey("app", "other") });
    invalid({ key: new ModuleKey("lib", "entry") });
    invalid({ revision: "" });
    invalid({ source: text + " " });
});

test("operations are in the order of the source", () => {
    invalid({ operations: [last, quiet] });
    invalid({ operations: [quiet, quiet] });
    invalid({ operations: [quiet, { ...last, start: text.length }] });
    invalid({ operations: [{ ...quiet, start: -1 }, last] });
});

test("each operation describes one declaration with all its parameters", () => {
    for (const [operations, code] of [
        [[{ ...quiet, start: 1 }, last], "EXTERNAL01"],
        [[quiet], "EXTERNAL01"],
        [[{ ...quiet, parameters: [] }, last], "EXTERNAL02"],
    ]) {
        const outcome = attach({ operations });
        assert.equal(outcome.kind(), Rejected);
        assert.equal(outcome.diagnostics().at(0).code(), code);
    }
});

test("an operation states failure, thread and reentry in the listed words", () => {
    for (const failure of ["Never", "MayFail"]) assert.equal(attach(first({ failure })).kind(), Accepted);
    for (const affinity of ["Independent", "CallingThread"]) assert.equal(attach(first({ affinity })).kind(), Accepted);
    assert.equal(attach(first({ reentrant: true, obligation: "Call it once" })).kind(), Accepted);
    invalid(first({ failure: "Sometimes" }));
    invalid(first({ affinity: "MainThread" }));
    invalid(first({ reentrant: 1 }));
    invalid(first({ obligation: "" }));
});

test("a parameter states its effects in the listed words", () => {
    invalid(input({ normal: "Some" }));
    invalid(input({ failure: "Some" }));
    invalid(input({ retained: 0 }));
    invalid(input({ callback: "Later" }));
    invalid(input({ condition: "Maybe" }));
});

test("only a residual condition has a text, and it needs one", () => {
    assert.equal(attach(input({ condition: "Residual", obligation: "x is true" })).kind(), Accepted);
    invalid(input({ condition: "Residual" }));
    invalid(input({ condition: "Residual", obligation: "" }));
    invalid(input({ obligation: "x is true" }));
    invalid(input({ condition: "ExcludeSignedMinimum", obligation: "x is true" }));
});
