import { internal } from "./diagnostic.js";
import { rowAt, rowCount } from "@platform/list";
import type { Assembly, Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import { Refusal, siteOf } from "@program/targets/refusal";
import { kindVoid } from "@types/domains/domains";
import type { CSharpOptions } from "./options.js";
import { selectExports } from "./public/exports.js";

export class CSharpSelection {
    readonly main: uint32 | null;
    readonly selected: Selection;

    constructor(main: uint32 | null, selected: owned<Selection>) {
        this.main = main;
        this.selected = move(selected);
    }
}

export function selectProgram(assembly: mut<Assembly>, options: CSharpOptions): CSharpSelection | Refusal {
    const selected = selectExports(assembly, options);
    const program: borrow<Program> = assembly.program;
    if (is<Refusal>(selected)) {
        return selected;
    }
    const unavailable = deviceUse(program, selected);
    if (unavailable !== null) {
        return unavailable;
    }
    if (program.main === null) {
        return new CSharpSelection(null, move(selected));
    }
    const main = selected.facts.driver.start ?? program.main;
    const body = selected.facts.bodies.instance(main);
    const instance = program.instance(main);
    if (
        !selected.facts.index.body(body) ||
        selected.facts.needsExecutor(body) ||
        !program.types.kind(instance.signature.result).same(kindVoid) ||
        instance.signature.inputs.count !== 0
    ) {
        return internal("expected a selected synchronous zero-input entry", siteOf(program, instance.origin));
    }
    return new CSharpSelection(body, move(selected));
}

// Device work is located by the checked demand, including launches hidden by a provider.
function deviceUse(program: Program, selected: Selection): Refusal | null {
    for (let i: uint32 = 0; i < rowCount(selected.facts.demand); i += 1) {
        const row = rowAt(selected.facts.demand, i);
        if (row.reason === "Placement" || row.reason === "Device" || row.reason === "DeviceCode") {
            return new Refusal(
                "CSHARP_LINK",
                "C# does not support GPU kernel launches. Use Mojo for GPU execution.",
                siteOf(program, row.origin),
            );
        }
    }
    return null;
}
