import assert from "node:assert/strict";
import test from "node:test";
import { application, build, execute } from "../support/build.mjs";
import { emit } from "./source.mjs";

const source = `import { drop } from "lang:classes";

function check(n: int32): int32 {
    if (n < 0) throw new Error("negative");
    return n;
}

function spread(n: int32): int32 { return check(n); }
function validate(n: int32): void { check(n); }
function discard(n: int32): void { validate(n); }
function stop(): never { throw new Error("stop"); }
function sometimes(p: boolean): int32 { return p ? stop() : 1; }

class Mark {
    log: mut<int32[]>;
    constructor(log: mut<int32[]>) { this.log = log; }
    @drop
    end(this: mut<this>): void { this.log.push(1); }
}

function work(n: int32, log: mut<int32[]>): int32 {
    const mark = new Mark(log);
    return check(n);
}

function record(n: int32, log: mut<int32[]>): int32 {
    try { return work(n, log); } finally { log.push(2); }
}

export function main(): void {
    let log: int32[] = [];
    if (spread(3) !== 3 || sometimes(false) !== 1) throw new Error("value");
    discard(1);
    try { discard(-1); } catch (error) { log.push(0); }
    try { record(-1, log); } catch (error) { log.push(3); }
    if (record(7, log) !== 7 || log.len() !== 6) throw new Error("count");
    if (log[0] !== 0 || log[1] !== 1 || log[2] !== 2 || log[3] !== 3) throw new Error("failure");
    if (log[4] !== 1 || log[5] !== 2) throw new Error("success");
}`;

test("only bare caller errors propagate directly, at the original operation", () => {
    const { project, diagnostic } = emit(source, true);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /\bspread\(3i32\)\? != 3/);
    assert.match(code, /fn discard\([^)]*\) -> Result<\(\), Failure> \{\s*validate\(n\)\s*\}/);
    assert.match(code, /fn validate\([^)]*\) -> Result<\(\), Failure> \{\s*check\(n\)\?;\s*Ok\(\(\)\)/);
    assert.match(code, /\(0, Err\(ts0_error\)\) => \{\s*return Err\(ts0_error\);/);
    assert.match(code, /Err\(ts0_error\) => \{\s*break 'catch/);
    const folder = application(project);
    const child = execute(folder, build(folder, false), []);
    assert.equal(child.status, 0, child.stderr);
});
