import assert from "node:assert/strict";
import { test } from "node:test";

export function supplierReads(check) {
    test("only target-owned builders may collect uses or mark parameter needs", () => {
        const imports = `
            import { Needs } from "@program/targets/parameters/dependence";
            import { ValueUses } from "@program/targets/parameters/uses";
        `;
        check(
            imports +
                `
            function gather(body) {
                let uses = new ValueUses();
                uses.collect(body);
                let needs = new Needs(1);
                needs.mark(0, 0);
                needs.close(0);
                needs.hide(0);
            }
        `,
        );
        assert.throws(() => check(imports + "function bad(n: Needs) { n.mark(0, 0); }"), /write through Needs.mark/);
        assert.throws(
            () => check(imports + "function bad(u: ValueUses, body) { u.collect(body); }"),
            /write through ValueUses.collect/,
        );
        assert.throws(
            () => check(imports + "function bad(n: Needs) { let x = new Needs(1); x = n; x.hide(0); }"),
            /write through Needs.hide/,
        );
    });

    test("a writer reads module constant escape without tracing or indexing loans", () => {
        const reader = `
        import type { ModuleConstantId } from "@core/storage/key";
        import type { Selection } from "@program/targets/publication/select";
        function escapes(selection: Selection, id: ModuleConstantId) {
            return selection.constantLoanEscapes(id);
        }
    `;
        check(reader);
        const query = "selection.constantLoanEscapes(id)";
        assert.throws(() => check(reader.replace(query, "selection.constantEscapes")), /Selection.constantEscapes/);
        assert.throws(() => check(reader.replace(query, "selection.facts.loans.nodes")), /LoanFlow.nodes/);
    });

    test("a writer reads supplier identities and both executor obligations at the use", () => {
        const reader = `
          import type {CallbackSupplier} from "@program/targets/control/bodies";
          import type {CallbackExecutor} from "@source/facts";
          import {cloneOf, validMachineShape, validWord} from "@core/operations/machine";
          function read(job:CallbackSupplier,mode:CallbackExecutor){
              return [job.invocation,job.callExecutor,job.endExecutor,mode.fresh];
          }
        `;
        check(reader);
        assert.throws(
            () => check(reader.replace("job.invocation", "job.invocation = 0")),
            /write to CallbackSupplier.invocation/,
        );
        assert.throws(() => check(reader.replace("job.invocation", "job.operation")), /CallbackSupplier.operation/);
        assert.throws(
            () => check(reader.replace("mode.fresh", "mode.fresh = false")),
            /write to CallbackExecutor.fresh/,
        );
        assert.throws(
            () => check(reader.replace("targets/control/bodies", "targets/selection/jobs")),
            /selection\/jobs/,
        );
    });

    test("writers read the whole definition without using a private loan bit", () => {
        const main = `
            import type { WrittenDefinition } from "@program/targets/needs/supply";
            import type { Storage, Result } from "@program/targets/control/bodies";
            import type { Storage as MachineStorage } from "@core/operations/machine";
            declare const operation: MachineStorage;
            declare const groups: WrittenDefinition;
            declare const s: Storage;
            declare const r: Result;
        `;
        check(main + "operation.action; groups.storedLoan(s); groups.interfaceLoan(r);");
        for (const expr of [
            "s.storedLoan",
            "s.interfaceLoan",
            "s.loanNode",
            "r.storedLoan",
            "r.interfaceLoan",
            "r.loanNode",
        ]) {
            assert.throws(() => check(main + expr + ";"), /unlisted member (Storage|Result)\./);
        }
    });

    test("a writer can ask for whole field suppliers without walking the loan graph", () => {
        const reader = `
        import type { Id } from "@base/identity/id";
        import type { Field } from "@core/storage/layout";
        import type { Program } from "@program/rows/program";
        import type { Selection } from "@program/targets/publication/select";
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
            import { type Selection, UnionSupply } from "@program/targets/publication/select";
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
            import { type Selection, FieldExtraction } from "@program/targets/publication/select";
            import type { TypeId } from "@types/rows/type-rows";
            function observed(selection: Selection, type: TypeId, member: TypeId) {
                if (selection.fieldNeedsPlace(type, 0) || selection.armNeedsPlace(type, member)) return true;
                const value = selection.fieldExtraction(type, 0);
                return value.taken || value.ended || value.unknown;
            }
        `;
        check(reader);
        assert.throws(() => check(reader.replace("value.taken", "selection.storage.placeFields")), /Selection.storage/);
        assert.throws(() => check(reader.replace("value.taken", "selection.extractions")), /Selection.extractions/);
        assert.throws(
            () => check(reader.replace("value.taken", "new FieldExtraction(false, false, false)")),
            /cannot construct FieldExtraction/,
        );
    });
}
