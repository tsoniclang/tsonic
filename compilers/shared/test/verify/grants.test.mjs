import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";

let api;
before(async () => {
    api = await compileClient("test/verify/grants.tsonic.ts", { roots: ["src/index.ts"] });
});

function check(source) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 1_000_000, 100_000, 100);
    api.limitAnalysis(project, 128, 100_000_000, 1000);
    api.limitEvaluation(project, 10_000, 128, 100_000);
    api.addModule(project, "app", "entry.ts", Buffer.from(source));
    api.addRoot(project, "app", "entry.ts");
    return api.checkSource(project);
}

const nested = `
class Leaf { value: string; constructor(value: string) { this.value = value; } }
class Root { left: Leaf; constructor(left: owned<Leaf>) { this.left = move(left); } }
function use(c: mut<string>): void { c = "ok"; }
export function run(x: mut<Root>): void {
    let a: mut<Root> = x;
    let b: mut<Leaf> = a.left;
    let c: mut<string> = b.value;
    use(c);
}`;

test("a mutable grant through a.left and b.value keeps both parent rights", () => {
    const result = check(nested);
    assert.deepEqual(
        result.diagnostics.map(row => row.code),
        [],
    );
    const depth = api.depth(result.assembly?.program);
    assert.ok(depth >= 3, "required support chain length " + depth);
});

test("a use of the original owner invalidates the nested editor", () => {
    const result = check(nested.replace("use(c);", 'x.left.value = "new"; use(c);'));
    assert.deepEqual(
        result.diagnostics.map(row => row.code),
        ["LOAN02"],
    );
});

test("inclusive last uses follow the two real arms and only the matching finalizer return", () => {
    assert.equal(api.lastReads(), true);
});

test("a shared resume keeps the matching caller and each search starts empty", () => {
    assert.equal(api.sharedReturn(), true);
});
