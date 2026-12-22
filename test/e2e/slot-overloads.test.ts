import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const overloads =
    "function choose<Signed extends comptime<int32>>():uint32{return uint32(1);}" +
    "function choose<Unsigned extends comptime<uint32>>():uint32{return uint32(2);}" +
    "function choose<Flag extends comptime<boolean>>():uint32{return uint32(3);}";
const ordinary = "function choose(label:string):uint32{return uint32(4);}";

test("typed named constants choose their exact static domain while bare literals tie and false chooses bool", () => {
    const text = "const signed:int32=1;const unsigned:uint32=1;const flag:boolean=false;" +
        "const first=choose<signed>();const second=choose<unsigned>();" +
        "const third=choose<flag>();const fourth=choose<false>();" + overloads;
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Accepted, text);
    const program = outcome.program();
    const { child, use, item } = observe(program);
    for (const [index, declaration, value] of [[3, 7, 1], [4, 8, 2], [5, 9, 3], [6, 9, 3]] as const) {
        assert.equal(use(item(index)).constant().low(), value);
        const call = child(item(index), 1);
        const entry = program.entry(use(call).entry()).value();
        assert.equal(entry.functionNode().same(item(declaration)), true);
        assert.equal(use(call).declaration().same(entry.declaration()), true);
    }
    const ambiguous = check("const bad=choose<1>();" + overloads + good);
    assert.equal(ambiguous.kind(), Rejected);
    assert.throws(() => ambiguous.program());
    assert.equal(ambiguous.diagnostics().count(), 1);
    assert.equal(ambiguous.diagnostics().at(0).code(), "CALL04");
});

test("an ordinary string overload is selected independently of declaration order", () => {
    const call = "const picked=choose(\"tag\");";
    for (const [text, declaration] of [[call + overloads + ordinary, 4], [call + ordinary + overloads, 1]] as const) {
        const outcome = check(text + good);
        assert.equal(outcome.kind(), Accepted, text);
        const program = outcome.program();
        const { child, use, item } = observe(program);
        assert.equal(use(item(0)).constant().low(), 4);
        assert.equal(use(child(item(0), 1)).declaration().same(use(item(declaration)).declaration()), true);
    }
});
