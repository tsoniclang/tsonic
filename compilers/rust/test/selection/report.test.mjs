import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/rust";
import { application, build, execute } from "../support/build.mjs";

function restoration(code, value) {
    const project = api.createProject(true);
    api.limitSource(project, 32, 65536, 65536, 100);
    api.limitAnalysis(project, 128, 10_000_000, 100);
    api.limitEvaluation(project, 10000, 100, 10000);
    const body = `import { attr, native } from "lang:attributes";

attr(native({ runtime: "failure.host", thread: "any", requires: "nothing", fails: true, ends: false, reenters: false }), {
    kind: native({ escapes: "no" }),
    code: native({ escapes: "no" }),
    message: native({ escapes: "no" }),
    place: native({ escapes: "no" }),
});
export declare function restore(kind: uint32 | null, code: ${code}, message: string, place: string): never;

export function main(): void {
    restore(0, ${value}, "bad input", "from client");
}
`;
    api.addModule(project, "app", "main.ts", Buffer.from(body));
    api.addRoot(project, "app", "main.ts");
    api.addDriver(project, "host", "app", "main.ts", "restore");
    return api.checkSource(project);
}

test("host failures keep the selected code alternative, message and place", () => {
    for (const [type, value] of [
        ["null | string | int32", "null"],
        ["int32 | null | string", "-42"],
        ["string | int32 | null", '"EBADF"'],
    ]) {
        const checked = restoration(type, value);
        assert.equal(checked.issue, null);
        assert.equal(checked.limit, null);
        assert.deepEqual(checked.diagnostics, []);
        const { project, diagnostic } = api.emitRust(checked.assembly, api.createOptions());
        assert.equal(diagnostic, null);
        assert.ok(!project.files.some(file => file.path === "fault.rs"));
        const code = project.files.map(file => file.text).join("\n");
        assert.match(code, /use tsonic_runtime::Failure;/);
        assert.match(code, /use tsonic_runtime::fault::NativeCode;/);
        assert.match(code, /Err\(Failure::from_host\(/);
        assert.match(code, /None => NativeCode::Absent,/);
        assert.match(code, /::Int32\((\w+)\)\) => NativeCode::Number\(\1\),/);
        assert.match(code, /::String\((\w+)\)\) => NativeCode::Name\(\(\*\1\)\.to_owned\(\)\),/);
        const folder = application(project);
        const run = execute(folder, build(folder, false), []);
        assert.equal(run.status, 1);
        assert.equal(run.stdout, "");
        assert.equal(run.stderr, "Error: bad input\n    at from client\n");
    }
});

test("the shared role check rejects a missing or incorrectly typed native code arm", () => {
    for (const type of ["null | string", "null | string | uint32"]) {
        const result = restoration(type, "null");
        assert.equal(result.assembly, null);
        assert.ok(
            result.diagnostics.some(row => row.code === "EXTERNAL02"),
            JSON.stringify(result.diagnostics),
        );
    }
});
