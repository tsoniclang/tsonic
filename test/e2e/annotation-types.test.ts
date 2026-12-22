import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected, type CheckedProgram, type TypeRef } from "../reader/client.mjs";
import { evaluation, check, good } from "../fixtures/consumer.ts";

function source(type: string): string { return "function f(value: " + type + "): void {}" + good; }

function parameter(program: CheckedProgram, position: number): TypeRef {
    const entry = program.entry(program.entries().at(position)).value();
    return program.type(entry.callableType()).value().parameterType(0);
}

test("function type inputs have their own identity, type and source rather than the outer slot type", () => {
    const text = source("(flag: boolean, value: string | null) => string | undefined");
    const result = check(text, new ProjectLimits(1, text.length, 23, 0, 1, 0xffff_ffff, 0xffff_ffff, evaluation));
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const entry = program.entry(program.entries().at(0)).value();
    const unit = program.source(program.root().module()).value();
    const reference = parameter(program, 0);
    const callback = program.type(reference).value();
    assert.equal(callback.kind(), "Callable");
    assert.equal(callback.parameterCount(), 2);
    assert.equal(program.type(callback.parameterType(0)).value().kind(), "Boolean");
    assert.equal(callback.parameterType(1).same(callback.resultType()), true);
    const alternatives = program.type(callback.resultType()).value();
    assert.equal(alternatives.kind(), "Union");
    assert.equal(alternatives.alternativeCount(), 2);
    const leaves = [0, 1].map(slot => program.type(alternatives.alternative(slot)).value().kind());
    assert.deepEqual(leaves.sort(), ["Absence", "String"]);
    assert.throws(() => callback.alternativeCount(), /Expected union/);
    assert.throws(() => alternatives.parameterCount(), /Expected callable/);
    for (const slot of [2, -1, 0.5]) assert.throws(() => alternatives.alternative(slot), RangeError);
    const nodes = unit.nodes();
    const expected: [string, string, string][] = [
        ["SignatureInput", "flag: boolean", "Boolean"], ["SignatureName", "flag", "Boolean"],
        ["Annotation", "boolean", "Boolean"], ["SignatureInput", "value: string | null", "Union"],
        ["SignatureName", "value", "Union"], ["Annotation", "string | null", "Union"],
        ["Annotation", "string", "String"], ["Annotation", "null", "Absence"],
        ["Annotation", "string | undefined", "Union"], ["Annotation", "string", "String"],
        ["Annotation", "undefined", "Absence"],
    ];
    assert.equal(program.use(nodes.at(5), entry.context()).value().type().same(reference), true);
    for (const [index, row] of expected.entries()) {
        const node = nodes.at(6 + index);
        const span = unit.node(node).value().span();
        const use = program.use(node, entry.context()).value();
        assert.deepEqual([use.kind(), text.slice(span.start(), span.end()), program.type(use.type()).value().kind()], row);
        assert.equal(use.parameterPosition(), 0);
    }
    for (let count = 0; count < 23; count++) {
        const lower = check(text, new ProjectLimits(1, text.length, count, 0, 1, 0xffff_ffff, 0xffff_ffff, evaluation));
        assert.equal(lower.kind(), Limited);
        assert.equal(lower.limit().dimension(), "nodes");
    }
});

test("union construction flattens, deduplicates and never distributes through callables", () => {
    const declarations = [
        "boolean | (null | string) | undefined | never",
        "string | (boolean | null) | string",
        "(() => string) | boolean",
        "() => string | boolean",
        "(flag: boolean) => () => string",
        "(other: boolean,)\n=> () => (string)",
        "undefined | null",
        "never | never",
    ];
    const sourceText = declarations.map((type, index) => "function f" + index + "(x: " + type + "): void {}").join("") + good;
    const result = check(sourceText);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const inputs = declarations.map((_, index) => parameter(program, index));
    const kinds = inputs.map(type => program.type(type).value().kind());
    assert.deepEqual(kinds, ["Union", "Union", "Union", "Callable", "Callable", "Callable", "Absence", "Never"]);
    assert.equal(parameter(program, 0).same(parameter(program, 1)), true);
    assert.equal(parameter(program, 4).same(parameter(program, 5)), true);
    assert.equal(program.type(parameter(program, 0)).value().alternativeCount(), 3);
    const callback = program.type(parameter(program, 3)).value();
    assert.equal(program.type(callback.resultType()).value().alternativeCount(), 2);
});

test("invalid signature prerequisites do not fabricate a body or mask independent findings", () => {
    const cases: [string, string][] = [
        ["() => (void | boolean)", "SIG02"],
        ["(item: void) => boolean", "SIG01"],
        ["(item: boolean, item: string) => void", "BIND01"],
        ["boolean | () => void", "SYN03"],
        ["(item: string)", "SYN03"],
        ["(void) => string", "SYN03"],
        ["() =>", "SYN03"],
        ["string |", "SYN03"],
        ["((x: boolean) => string", "SYN03"],
    ];
    for (const [input, code] of cases) {
        const result = check(source(input));
        assert.equal(result.kind(), Rejected, input);
        assert.equal(result.diagnostics().at(0).code(), code, input);
    }
    const invalid = check("function broken(): boolean | void {} function other(): string {}" + good);
    const errors = invalid.diagnostics();
    assert.equal(errors.count(), 2);
    assert.equal(errors.at(0).code(), "SIG02");
    assert.equal(errors.at(1).code(), "BODY01");
    assert.equal(errors.at(1).expected(), "String");
});

test("right-nested signatures resolve on the bounded compiler stack, not the engine stack", () => {
    const depth = 16_384;
    const text = source("()=>".repeat(depth) + "boolean");
    const exact = check(text, new ProjectLimits(1, text.length, depth + 12, 0, depth, 0xffff_ffff, 0xffff_ffff, evaluation));
    assert.equal(exact.kind(), Accepted);
    const program = exact.program();
    let type = parameter(program, 0);
    for (let level = 0; level < depth; level++) {
        const signature = program.type(type).value();
        assert.equal(signature.parameterCount(), 0);
        type = signature.resultType();
    }
    assert.equal(program.type(type).value().kind(), "Boolean");
    const cut = check(text, new ProjectLimits(1, text.length, depth + 12, 0, depth - 1, 0xffff_ffff, 0xffff_ffff, evaluation)).limit();
    assert.equal(cut.dimension(), "depth");
    assert.equal(cut.used(), depth - 1);
    assert.equal(cut.site().span()?.start(), 18 + (depth - 1) * 4);
});
