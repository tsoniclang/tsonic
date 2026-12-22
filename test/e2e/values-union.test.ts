import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

function accepted(source: string) {
    const outcome = check(source + good);
    assert.equal(outcome.kind(), Accepted, source);
    return observe(outcome.program());
}

test("transparent union aliases select a unique fitting or default arm independent of order", () => {
    for (const pair of ["int8 | uint8", "uint8 | int8"]) {
        const prefix = "type Choice=" + pair + ";type Value=Choice;";
        const { use, item } = accepted(prefix + "const positive:Value=200;const negative:Value=-1;");
        assert.equal(use(item(2)).constant().kind(), "UInt8");
        assert.equal(use(item(2)).constant().low(), 200);
        assert.equal(use(item(3)).constant().kind(), "Int8");
        assert.equal(use(item(3)).constant().low(), 255);
        const ambiguous = check(prefix + "const value:Value=3;" + good);
        assert.equal(ambiguous.kind(), Rejected);
        assert.equal(ambiguous.diagnostics().count(), 1);
        assert.equal(ambiguous.diagnostics().at(0).code(), "NUM02");
        assert.throws(() => ambiguous.program());
    }
    for (const pair of ["int32 | float64", "float64 | int32"]) {
        const { use, item } = accepted(`type Choice=${pair};
function identity<Value extends ImplicitlyCopyable>(value:Value):Value {return value;}
function real(value:Choice):boolean {return is<float64>(value);}
const whole=real(identity<Choice>(3));
const fractional=real(identity<Choice>(3.0));
const selected=real(identity<Choice>(float64(3)));`);
        assert.equal(use(item(3)).constant().boolean(), false);
        assert.equal(use(item(4)).constant().boolean(), true);
        assert.equal(use(item(5)).constant().boolean(), true);
    }
});

test("a known type-test outcome never skips or duplicates its operand in required evaluation", () => {
    for (const target of ["int32", "float64"]) {
        const { use, item } = accepted(`function next(value:mut<int32>):int32 {
    value += 1;
    return value;
}
function run():int32 {
    let calls = 0;
    if (is<${target}>(next(calls))) return calls;
    return -calls;
}
const observed = run();`);
        const result = use(item(2));
        assert.equal(result.constant().kind(), "Int32");
        assert.equal(result.constant().low(), target === "int32" ? 1 : 0xffff_ffff);
    }
});
