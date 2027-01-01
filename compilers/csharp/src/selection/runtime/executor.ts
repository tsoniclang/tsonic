import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import type { TypeRow } from "@types/rows/type-rows";
import type { ExternalRules } from "@source/external";
import type { Program } from "@program/rows/program";
import type { Routines } from "../../layout/generic/routines.js";
import type { Shapes } from "../../layout/size.js";
import type { Selection } from "@program/targets/publication/select";
import type { Publication } from "../../tree/publication.js";
import type { Dispatch } from "../../tree/tree.js";
import type { Adapter } from "../../tree/binding.js";

export function executorInputs(
    selected: Selection,
    type: string,
    admission: boolean,
    exports: mut<Publication[]>,
): void {
    for (let i: uint32 = 0; i < exports.len(); i += 1) {
        const publishes = exports[i].waits || exports[i].result.needsFrame;
        if (selected.facts.needsExecutor(exports[i].id) || (publishes && admission)) {
            exports[i].executor = type;
        }
    }
}

// A native call that only keeps its inputs, such as that of Allocation<H, T>, ends none of them.
export function externalExecutor(
    program: Program,
    selected: Selection,
    routines: Routines,
    key: Id<ExternalKey>,
): boolean {
    const effects = program.external(key).rules.effects;
    return effects.runtime === null && routines.operation(key) === null
        ? selected.facts.needsExecutorExternal(key)
        : effects.needsExecutor;
}

export function adapterInputs(shapes: Shapes, type: string, row: mut<Adapter>): void {
    const program: borrow<Program> = shapes.program;
    const key = new Id<ExternalKey>(row.id);
    const rules: borrow<ExternalRules> = program.external(key).rules;
    row.nativeCaller = rules.effects.needsExecutor;
    const needed = externalExecutor(program, shapes.selected, shapes.table.routines, key);
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const callback = row.inputs[i].callback;
        if (callback === null || row.access === "runtime") {
            continue;
        }
        const entry = rules.input(i).executor;
        if (entry !== null) {
            row.inputs[i].fresh = entry.fresh;
            if (!entry.fresh) {
                row.inputs[i].entry = type;
            }
        }
    }
    if (needed) {
        row.executor = type;
    }
}

export function dispatchInput(program: Program, selected: Selection, type: string, row: mut<Dispatch>): void {
    const id = new Id<TypeRow>(row.id);
    const slot = row.slot;
    const needed =
        slot === null
            ? selected.facts.needsExecutorValue(id)
            : selected.facts.needsExecutorRequirement(program.requirementAt(id, slot));
    if (needed) {
        row.executor = type;
    }
}
