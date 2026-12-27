import { internal } from "./diagnostic.js";
import { prepareShapes } from "../layout/shape.js";
import { Shapes, type ShapeTable } from "../layout/size.js";
import type { Publication } from "../tree/publication.js";
import { publications } from "./publication.js";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { Refusal, siteOf } from "@program/targets/refusal";
import { kindVoid, kindTask } from "@types/domains/domains";
import type { CSharpOptions } from "./options.js";
import { selectExports } from "./exports.js";

export class CSharpSelection {
    readonly table: ShapeTable;
    readonly main: uint32 | null;
    publications: Publication[];
    readonly waits: boolean;
    readonly selected: Selection;

    constructor(main: uint32 | null, waits: boolean, selected: owned<Selection>, table: owned<ShapeTable>) {
        this.table = move(table);
        this.main = main;
        this.publications = [];
        this.waits = waits;
        this.selected = move(selected);
    }
}

export function selectProgram(program: Program, options: CSharpOptions): CSharpSelection | Refusal {
    const selected = selectExports(program, options);
    if (is<Refusal>(selected)) return selected;
    const unavailable = deviceUse(program, selected);
    if (unavailable !== null) return unavailable;
    const table = prepareShapes(program, selected);
    if (program.main === null) {
        if (options.internalOnly) return new CSharpSelection(null, false, move(selected), move(table));
        const rows = publications(new Shapes(program, table, selected), selected.entries);
        if (is<Refusal>(rows)) return rows;
        let library = new CSharpSelection(null, false, move(selected), move(table));
        library.publications = move(rows);
        return move(library);
    }
    const main = rowAt(selected.entries, 0).instance;
    const instance = program.instance(main);
    const result = instance.signature.result;
    const waits = program.types.kind(result).same(kindTask);
    if (!program.types.kind(waits ? program.types.argument(result, 0) : result).same(kindVoid) || instance.signature.inputs.count !== 0) {
        return internal("entry other than main(): void or Task<void>", siteOf(program, instance.origin));
    }
    return new CSharpSelection(main.position, waits, move(selected), move(table));
}

// Device work is located by the checked demand, including launches hidden by a provider.
function deviceUse(program: Program, selected: Selection): Refusal | null {
    for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
        const row = rowAt(selected.demand, i);
        if (row.reason === "Placement" || row.reason === "Device" || row.reason === "DeviceCode") {
            return new Refusal("CSHARP_LINK", "C# does not support GPU kernel launches. Use Mojo for GPU execution.", siteOf(program, row.origin));
        }
    }
    return null;
}
