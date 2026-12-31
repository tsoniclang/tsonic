import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import type { TypeRow } from "@types/rows/type-rows";
import type { ExternalRules } from "@source/external";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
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

export function adapterInputs(program: Program, selected: Selection, type: string, row: mut<Adapter>): void {
    const key = new Id<ExternalKey>(row.id);
    const rules: borrow<ExternalRules> = program.external(key).rules;
    row.nativeCaller = rules.effects.needsExecutor;
    let needed = rules.effects.needsExecutor;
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
            continue;
        }
        const id = new Id<TypeRow>(callback);
        if (row.inputs[i].conversion === "Method") {
            needed = needed || selected.facts.needsExecutorRequirement(program.requirementAt(id, 0));
        } else {
            needed = needed || selected.facts.needsExecutorValue(id);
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
