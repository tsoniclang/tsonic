import { internal } from "./diagnostic.js";
import { prepareShapes } from "../layout/shape.js";
import { Shapes, type ShapeTable } from "../layout/size.js";
import type { Publication } from "../tree/publication.js";
import { publications } from "./publication.js";
import { rowAt } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Reach } from "@program/targets/reach";
import { Refusal, siteOf } from "@program/targets/refusal";
import { kindVoid, kindTask } from "@types/domains/domains";
import type { CSharpOptions } from "./options.js";
import { selectExports } from "./exports.js";

export class Selection {
    readonly table: ShapeTable;
    readonly main: uint32 | null;
    publications: Publication[];
    readonly waits: boolean;
    readonly reach: Reach;

    constructor(main: uint32 | null, waits: boolean, reach: owned<Reach>, table: owned<ShapeTable>) {
        this.table = move(table);
        this.main = main;
        this.publications = [];
        this.waits = waits;
        this.reach = move(reach);
    }
}

export function selectProgram(program: Program, options: CSharpOptions): Selection | Refusal {
    const entries = selectExports(program, options);
    if (is<Refusal>(entries)) return entries;
    const table = prepareShapes(program);
    let reach = new Reach(program, entries);
    if (program.main === null) {
        if (options.internalOnly) return new Selection(null, false, move(reach), move(table));
        const rows = publications(new Shapes(program, table), entries);
        if (is<Refusal>(rows)) return rows;
        let library = new Selection(null, false, move(reach), move(table));
        library.publications = move(rows);
        return move(library);
    }
    const main = rowAt(entries, 0).instance;
    const instance = program.rows.instances.at(main);
    const result = instance.signature.result;
    const waits = program.types.kind(result).same(kindTask);
    if (!program.types.kind(waits ? program.types.argument(result, 0) : result).same(kindVoid) || instance.signature.inputs.count !== 0) {
        return internal("entry other than main(): void or Task<void>", siteOf(program, instance.origin));
    }
    return new Selection(main.position, waits, move(reach), move(table));
}
