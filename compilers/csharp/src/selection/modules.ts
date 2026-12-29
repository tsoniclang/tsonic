import { internal } from "./diagnostic.js";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { Refusal, siteOf } from "@program/targets/refusal";
import { kindVoid, kindTask } from "@types/domains/domains";
import type { CSharpOptions } from "./options.js";
import { selectExports } from "./exports.js";

export class CSharpSelection {
    readonly main: uint32 | null;
    readonly waits: boolean;
    readonly selected: Selection;

    constructor(main: uint32 | null, waits: boolean, selected: owned<Selection>) {
        this.main = main;
        this.waits = waits;
        this.selected = move(selected);
    }
}

export function selectProgram(program: Program, options: CSharpOptions): CSharpSelection | Refusal {
    const selected = selectExports(program, options);
    if (is<Refusal>(selected)) {
        return selected;
    }
    const unavailable = deviceUse(program, selected);
    if (unavailable !== null) {
        return unavailable;
    }
    if (program.main === null) {
        return new CSharpSelection(null, false, move(selected));
    }
    const start = selected.driver.start;
    const main = start ?? rowAt(selected.entries, 0).instance;
    const instance = program.instance(main);
    const result = instance.signature.result;
    const waits = program.types.kind(result).same(kindTask);
    if (start !== null && (waits || selected.needsExecutor(selected.bodies.instance(start)))) {
        return internal(
            "driver start must be synchronous and establish its own executor",
            siteOf(program, instance.origin),
        );
    }
    if (
        !program.types.kind(waits ? program.types.argument(result, 0) : result).same(kindVoid) ||
        instance.signature.inputs.count !== 0
    ) {
        return internal("entry other than main(): void or Task<void>", siteOf(program, instance.origin));
    }
    return new CSharpSelection(main.position, waits, move(selected));
}

// Device work is located by the checked demand, including launches hidden by a provider.
function deviceUse(program: Program, selected: Selection): Refusal | null {
    for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
        const row = rowAt(selected.demand, i);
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
