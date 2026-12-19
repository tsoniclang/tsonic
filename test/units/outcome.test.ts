import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSource } from "@tsonic/host";
import { checkTsonicProject } from "@tsoniclang/tsts";
import { accepted, entry, project, rejected } from "../e2e/project.ts";

test("one checking authority owns file identity, diagnostics and final acceptance", () => {
    assert.ok(checkSource === checkTsonicProject);
    const program = accepted(project("export const message = 'test';"));
    const root = program.roots[0];
    if (!root) assert.fail("Missing root");
    assert.ok(root === program.getSourceFile(entry));
    assert.ok(program.getSourceFileQueries(root).sourceFile === root);
    assert.equal(program.diagnostics.length, 0);
    assert.ok(Object.isFrozen(program));
    const bad = rejected(project("export const missing: number = false; function f(){ return absent; }"));
    assert.deepEqual(bad.map(issue => issue.code), [2322, 2304]);
    assert.ok(bad[0]?.file !== undefined && bad[0].file === bad[1]?.file);
    assert.ok(!program.containsSourceFile(bad[0].file));
});

test("neither an unchecked setup nor an incomplete comparison can escape as a checked program", () => {
    const code = "type Repeat<T> = T extends unknown ? Repeat<T> : never; type Demand = Repeat<true>;";
    for (const prefix of ["", "const bad: string = false; "]) {
        const result = checkSource(project(prefix + code));
        if (result.kind !== "blocked") assert.fail(result.kind);
        assert.equal("program" in result, false);
        assert.equal(result.stop.kind, "limit");
        assert.equal(result.stop.fileName, entry);
        assert.equal(result.diagnostics.some(issue => issue.code === 2322), prefix.length !== 0);
    }
    const input = project("// @ts-nocheck\nexport const valid = 1;");
    assert.ok(rejected(input).some(issue => issue.code === 100002));
});
