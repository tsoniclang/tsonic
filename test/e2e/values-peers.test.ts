import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { check, evaluation, good, observe } from "../fixtures/consumer.ts";

function accepted(source: string) {
    const result = check(source + good);
    assert.equal(result.kind(), Accepted, source);
    return result.program();
}

function denied(source: string) {
    const result = check(source + good);
    assert.equal(result.kind(), Rejected, source);
    assert.throws(() => result.program());
    assert.equal(result.diagnostics().count(), 1, source);
    return result.diagnostics().at(0);
}

test("only the established numeric peer supplies the same-domain context, in either operand order", () => {
    for (const token of ["<", "<=", ">", ">=", "===", "!==", "&", "|", "^", "+"]) {
        for (const left of [true, false]) {
            const operands = left ? ["(127 + 1)", "int8(0)"] : ["int8(0)", "(127 + 1)"];
            const source = "const result = " + operands.join(" " + token + " ") + ";";
            const { child, use, item } = observe(accepted(source));
            const operation = child(item(0), 1);
            const sum = child(child(operation, left ? 0 : 1), 0);
            assert.equal(use(sum).operandDomain(), "Int8", source);
            assert.equal(use(sum).arithmeticPolicy(), "Wrapping", source);
            const fault = denied("const result = checked(" + operands.join(" " + token + " ") + ");");
            assert.equal(fault.code(), "CONST04", source);
            assert.equal(fault.actual(), "Overflow", source);
        }
    }
});

test("peer dependency does not change first reached fault or retype an established operand", () => {
    const cases: [string, string, string][] = [["(127+1) < (int8(1)/0)", "Overflow", "127+1"],
        ["(int8(1)/0) === (127+1)", "ZeroDivisor", "int8(1)/0"]];
    for (const [operation, cause, failed] of cases) {
        const source = "const result = checked(" + operation + ");";
        const issue = denied(source);
        assert.equal(issue.code(), "CONST04");
        assert.equal(issue.actual(), cause);
        assert.equal(issue.related().at(0).span().start(), source.indexOf(failed));
    }
    const mismatch = "function wrong(value:uint8):boolean{return value < (int32(1)+2);}";
    assert.equal(denied(mismatch).code(), "BODY03");
    const outside = "function wrong(value:uint8):boolean{return value === (256+1);}";
    const fit = denied(outside);
    assert.equal(fit.code(), "NUM01");
    assert.equal(fit.span().start(), outside.indexOf("256"));
});

test("shifts contextualize a pure left operand from the result but independently require a uint32 count", () => {
    const source = "function shift(distance:uint32):uint8{return (1+2)<<distance;}"
        + "const shifted=shift(1);const other=uint8(3)<<(1+1);";
    const { use, item } = observe(accepted(source));
    assert.equal(use(item(1)).constant().kind(), "UInt8");
    assert.equal(use(item(1)).constant().low(), 6);
    assert.equal(use(item(2)).constant().kind(), "UInt8");
    assert.equal(use(item(2)).constant().low(), 12);
    assert.equal(denied("function wrong(distance:uint8):uint8{return (1+2)<<distance;}").code(), "BODY03");
});

test("every work cut through right-to-left typing withholds the result and charges each token once", () => {
    const text = "const selected=(127+1) < int8(0);" + good;
    const literals = new Map<number, number>();
    for (let work = 0; work < 500; work += 1) {
        const result = check(text, new ProjectLimits(1, text.length, 100, 2, 12, work, 32, evaluation));
        if (result.kind() === Accepted) {
            const { use, item } = observe(result.program());
            assert.equal(use(item(0)).constant().boolean(), true);
            assert.equal(literals.size, 3);
            assert.deepEqual([...literals.values()].sort((left, right) => left - right),
                [text.indexOf("127"), text.indexOf("+1") + 1, text.indexOf("(0)") + 1]);
            return;
        }
        assert.equal(result.kind(), Limited);
        assert.throws(() => result.program());
        const limit = result.limit();
        if (limit.site().operation() === "literal") {
            const span = limit.site().span();
            assert.ok(span);
            assert.equal(limit.requested(), span.end() - span.start());
            literals.set(limit.used(), span.start());
        }
    }
    assert.fail("no complete project within fixture budget");
});
