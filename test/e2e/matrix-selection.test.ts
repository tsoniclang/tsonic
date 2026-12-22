import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, type CheckedProgram, Rejected, type TypeRef } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

function assertDimensions(program: CheckedProgram, representation: TypeRef, rows: number, columns: number): void {
    const concrete = program.type(representation).value();
    assert.equal(concrete.kind(), "Nominal");
    assert.equal(concrete.typeArgumentCount(), 2);
    assert.equal(program.type(concrete.typeArgument(0)).value().staticLow(), rows);
    assert.equal(program.type(concrete.typeArgument(1)).value().staticLow(), columns);
}

function refuse(text: string, code: string): void {
    const outcome = check(text);
    assert.equal(outcome.kind(), Rejected, text);
    assert.equal(outcome.diagnostics().at(0).code(), code, text);
    assert.throws(() => outcome.program());
}

const matrix = `class Matrix<RowExtent extends comptime<uint32>, ColumnExtent extends comptime<uint32>> {
    static [operators.multiply]<LeftRows extends comptime<uint32>, SharedColumns extends comptime<uint32>, RightColumns extends comptime<uint32>>(
        left: Matrix<LeftRows, SharedColumns>,
        right: Matrix<SharedColumns, RightColumns>
    ): Matrix<LeftRows, RightColumns> {
        return new Matrix<LeftRows, RightColumns>();
    }
}`;

const wrapper = `function multiplyMatched<Rows extends comptime<uint32>, Shared extends comptime<uint32>, Columns extends comptime<uint32>>(
    left: Matrix<Rows, Shared>,
    right: Matrix<Shared, Columns>
): Matrix<Rows, Columns> {
    return left * right;
}`;

const programSource = matrix + wrapper + `export function main(): void {
    new Matrix<2, 3>() * new Matrix<3, 4>();
    multiplyMatched(new Matrix<5, 6>(), new Matrix<6, 7>());
    multiplyMatched(new Matrix<8, 9>(), new Matrix<9, 10>());
}`;

function accepted() {
    const outcome = check(programSource);
    assert.equal(outcome.kind(), Accepted);
    return outcome.program();
}

test("generic matrix multiplication yields the 2 by 4 result and ordered slots", () => {
    const program = accepted();
    const { child, use } = observe(program);
    const mainBody = program.entry(program.root().entry()).value().body();
    const site = child(child(mainBody, 0), 0);
    const call = use(site);
    assert.equal(call.kind(), "OperatorCall");
    assert.equal(call.operator(), "Multiply");
    assert.equal(call.argumentCount(), 2);
    for (const position of [0, 1]) {
        assert.equal(call.argumentAt(position).same(child(site, position)), true);
        assert.equal(call.argumentAccess(position), "ReadArgument");
    }
    assertDimensions(program, use(child(site, 0)).type(), 2, 3);
    assertDimensions(program, use(child(site, 1)).type(), 3, 4);
    assertDimensions(program, call.type(), 2, 4);
    assert.equal(call.typeArgumentCount(), 3);
    const entry = program.entry(call.entry()).value();
    assert.equal(entry.declaration().same(call.declaration()), true);
    assert.equal(entry.callableType().same(call.callableType()), true);
    assert.equal(entry.typeArgumentCount(), 3);
    const expectedTerms = [2, 3, 4];
    for (const [position, expected] of expectedTerms.entries()) {
        assert.equal(entry.typeArgument(position).same(call.typeArgument(position)), true);
        assert.equal(program.type(call.typeArgument(position)).value().staticLow(), expected);
    }
});

test("the matched wrapper reaches two concrete instances", () => {
    const program = accepted();
    const { child, use } = observe(program);
    const mainBody = program.entry(program.root().entry()).value().body();
    const firstSelection = use(child(child(mainBody, 1), 0));
    const secondSelection = use(child(child(mainBody, 2), 0));
    assert.equal(firstSelection.kind(), "SourceCall");
    assert.equal(secondSelection.kind(), "SourceCall");
    assert.equal(firstSelection.entry().same(secondSelection.entry()), false);
    const firstInstance = program.entry(firstSelection.entry()).value();
    const secondInstance = program.entry(secondSelection.entry()).value();
    assert.equal(firstInstance.declaration().same(secondInstance.declaration()), true);
    assert.equal(firstInstance.context().same(secondInstance.context()), false);
    assert.equal(firstInstance.typeArgumentCount(), 3);
    assert.equal(secondInstance.typeArgumentCount(), 3);
    const firstOperation = program.use(child(child(firstInstance.body(), 0), 0), firstInstance.context()).value();
    const secondOperation = program.use(child(child(secondInstance.body(), 0), 0), secondInstance.context()).value();
    assert.equal(firstOperation.kind(), "OperatorCall");
    assert.equal(secondOperation.kind(), "OperatorCall");
    const directCall = use(child(child(mainBody, 0), 0));
    assert.equal(firstOperation.declaration().same(directCall.declaration()), true);
    assert.equal(secondOperation.declaration().same(directCall.declaration()), true);
    assert.equal(firstOperation.entry().same(secondOperation.entry()), false);
    for (const [operation, expected] of [[firstOperation, [5, 6, 7]], [secondOperation, [8, 9, 10]]] as const) {
        const entry = program.entry(operation.entry()).value();
        assert.equal(operation.typeArgumentCount(), expected.length);
        for (const [position, value] of expected.entries()) {
            const term = operation.typeArgument(position);
            assert.equal(entry.typeArgument(position).same(term), true);
            assert.equal(program.type(term).value().staticLow(), value);
        }
        assertDimensions(program, operation.type(), expected[0], expected[2]);
    }
});

test("mismatched extents and distinct open dimensions are rejected", () => {
    const mismatch = matrix + `export function main(): void {
        new Matrix<2, 3>() * new Matrix<2, 4>();
    }`;
    refuse(mismatch, "CALL06");
    const distinctDimensions = matrix + `function combineSame<FirstExtent extends comptime<uint32>, SecondExtent extends comptime<uint32>>(
        left: Matrix<FirstExtent, SecondExtent>,
        right: Matrix<FirstExtent, SecondExtent>
    ): Matrix<FirstExtent, SecondExtent> {
        return left * right;
    }` + good;
    refuse(distinctDimensions, "CALL06");
});
