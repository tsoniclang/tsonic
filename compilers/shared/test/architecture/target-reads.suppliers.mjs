import assert from "node:assert/strict";
import { test } from "node:test";

export function supplierReads(check) {
    test("a writer can ask for whole field suppliers without walking the loan graph", () => {
        const reader = `
        import type { Id } from "@base/identity/id";
        import type { Field } from "@core/storage/layout";
        import type { Program } from "@program/rows/program";
        import type { Selection } from "@program/targets/control/select";
        import { type List, rowAt } from "@platform/list";
        import { fieldSuppliers } from "@program/targets/selection/loan-suppliers";
        function supplied(program: Program, selection: Selection, fields: List<Id<Field>>) {
            const result = rowAt(fieldSuppliers(program, selection.facts, fields), 0);
            return [result.whole, result.projected, result.unresolved];
        }
    `;
        check(reader);
        assert.throws(() => check(reader.replaceAll("fieldSuppliers", "LoanSuppliers")), /LoanSuppliers/);
        assert.throws(() => check(reader.replace("result.whole", "selection.facts.loans.nodes")), /LoanFlow.nodes/);
    });

    test("writers can read the selected union suppliers but cannot construct them or follow private nodes", () => {
        const reader = `
            import { type Selection, UnionSupply } from "@program/targets/control/select";
            import type { Id } from "@base/identity/id";
            import type { Field } from "@core/storage/layout";
            import type { ClosureId } from "@core/storage/key";
            function supplies(selection: Selection, closure: ClosureId, field: Id<Field>) {
                selection.unions.binding(0, 2);
                selection.unions.capture(closure, 0);
                selection.unions.field(field);
                const input = selection.unions.input(0, 1);
                const result = selection.unions.result(0);
                return input !== null && result !== null && input.whole && !input.unknown &&
                    (result.moved || result.copied || result.lent || result.narrower || result.escapes);
            }
        `;
        check(reader);
        assert.throws(
            () => check(reader.replace("input.whole", "selection.unions.positions")),
            /UnionSuppliers.positions/,
        );
        assert.throws(
            () => check(reader.replace("input.whole", "new UnionSupply(1, false)")),
            /cannot construct UnionSupply/,
        );
    });
    test("writers may read field extractions without minting them or accessing the collection", () => {
        const reader = `
            import { type Selection, FieldExtraction } from "@program/targets/control/select";
            import type { TypeId } from "@types/rows/type-rows";
            function observed(selection: Selection, type: TypeId) {
                const value = selection.fieldExtraction(type, 0);
                return value.taken || value.ended || value.unknown;
            }
        `;
        check(reader);
        assert.throws(() => check(reader.replace("value.taken", "selection.extractions")), /Selection.extractions/);
        assert.throws(
            () => check(reader.replace("value.taken", "new FieldExtraction(false, false, false)")),
            /cannot construct FieldExtraction/,
        );
    });
}
