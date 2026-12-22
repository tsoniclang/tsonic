import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, ExternalModule, ExternalOperation, ExternalParameter, ProjectRoot, Rejected, SourceInput,
    SourceProject } from "../reader/client.mjs";
import { generous, good, root } from "../fixtures/consumer.ts";

// An external operation has no body, so its contract alone says whether it replaces the whole value of a mutable input.
const text = `
    export declare function reset(t: mut<Tx>): void;
    class Tx {
        id: int32;
        constructor(n: int32) { this.id = n; }
        @finish end(this: owned<Tx>): void { reset(this); }
    }
` + good;

function check(normal, failure, fails) {
    const start = text.indexOf("export declare");
    const parameter = new ExternalParameter(normal, failure, false, "Never", "None", null);
    const operation = new ExternalOperation(start, [parameter], fails ? "MayFail" : "Never", "Independent", false, null);
    const unit = new SourceInput(root(), "entry.ts", "src/entry.ts", new TextEncoder().encode(text),
        new ExternalModule(root(), "r1", text, [operation]));
    return checkSource(new SourceProject(ProjectRoot.application(root()), [unit], [], generous, true));
}

test("a finish method cannot let an external operation replace its receiver", () => {
    const replaces = [["Replace", "None", false], ["Replace", "None", true], ["None", "Replace", true], ["Contents", "Replace", true]];
    for (const [normal, failure, fails] of replaces) {
        const outcome = check(normal, failure, fails);
        assert.equal(outcome.kind(), Rejected, normal + " " + failure);
        const first = outcome.diagnostics().at(0);
        assert.equal(first.code(), "FINISH03");
        assert.equal(text.slice(first.span().start(), first.span().end()), "this");
    }
});

test("an external operation can change the contents of a receiver", () => {
    for (const [normal, failure, fails] of [["Contents", "None", false], ["None", "Contents", true], ["Contents", "Contents", true]]) {
        assert.equal(check(normal, failure, fails).kind(), Accepted, normal + " " + failure);
    }
});
