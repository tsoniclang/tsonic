import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";

function check(options = {}, expected = null) {
    const {
        category = "handle",
        origin = ", this",
        escape = 'receiver: { escapes: "result" },',
        requires = '{ text: "Keep the referenced item alive and unchanged throughout the loan." }',
        body = "",
    } = options;
    const source = `import { attr, native } from "lang:attributes";
        import { Copy } from "lang:capabilities";
        import { unsafe } from "lang:unsafe";
        class Data { count: uint32; constructor() { this.count = 0; } }
        attr(native({ category: "${category}" }), {
            read: native({ thread: "any", fails: false, reenters: false, ${escape} requires: ${requires} })
        });
        export declare class Handle implements Copy { read(): borrow<Data${origin}>; }
        ${body}`;
    const p = api.createProject(false);
    api.limitSource(p, 64, 1000000, 100000, 100);
    api.limitAnalysis(p, 256, 10000000, 5000);
    api.limitEvaluation(p, 1000000, 128, 8000000);
    api.addModule(p, "pkg", "handle.ts", Buffer.from(source));
    api.addRoot(p, "pkg", "handle.ts");
    const { assembly, issue, limit, diagnostics } = api.checkSource(p);
    const program = assembly?.program ?? null;
    const details = JSON.stringify([issue, limit, diagnostics.slice(0, 4)]);
    assert.equal(program !== null, expected === null, details);
    if (expected !== null) {
        assert.ok(
            diagnostics.some(d => d.code === expected),
            details,
        );
    }
}
test("an explicitly lent handle may supply stable storage", () =>
    check({
        body: "export function read(x: Handle): uint32 { return unsafe(() => x.read()).count; }",
    }));
test("a handle loan still requires acknowledgement at use", () =>
    check(
        {
            body: "export function read(x: Handle): uint32 { return x.read().count; }",
        },
        "UNSAFE01",
    ));
test("no implicit loan out of a copy", () => check({ origin: "" }, "EXTERNAL02"));
test("require a stated escape for the handle", () => check({ escape: "" }, "EXTERNAL02"));
test("require the residual storage obligation", () => check({ requires: '"nothing"' }, "EXTERNAL02"));
test("a copied value has no independent storage", () => check({ category: "value" }, "EXTERNAL02"));
test("the handle variable must outlive a saved loan", () =>
    check(
        {
            body: `function copy(x: Handle): Handle { return x; }
        export function read(x: Handle): uint32 {
            const item: borrow<Data> = unsafe(() => copy(x).read());
            return item.count;
        }`,
        },
        "LOAN01",
    ));
