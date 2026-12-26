import type { Publication } from "../tree/publication.js";
import { publications } from "./publication.js";
import { BodyList } from "@program/rows/body-list";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Reach } from "@program/targets/reach";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import { kindVoid, kindTask } from "@types/domains/domains";
import type { CSharpOptions } from "./options.js";
import { selectExports } from "./exports.js";

export class Selection {
    readonly main: uint32 | null;
    publications: Publication[];
    readonly waits: boolean;
    readonly reach: Reach;

    constructor(main: uint32 | null, waits: boolean, reach: owned<Reach>) {
        this.main = main;
        this.publications = [];
        this.waits = waits;
        this.reach = move(reach);
    }
}

export function selectProgram(program: Program, options: CSharpOptions): Selection | Refusal {
    const entries = selectExports(program, options);
    if (is<Refusal>(entries)) return entries;
    let reach = new Reach(program, entries);
    if (rowCount(program.kernels.launches) !== 0) {
        const bodies = new BodyList(program);
        for (let i: uint32 = 0; i < rowCount(program.kernels.launches); i += 1) {
            const launch = rowAt(program.kernels.launches, i);
            const body = rowAt(program.kernels.hosts, launch.host).body;
            for (let j: uint32 = 0; j < reach.bodies.count(); j += 1) {
                if (reach.bodies.at(j) !== body) continue;
                const row = bodies.code(program, body).body.rows.operations.at(launch.operation);
                return unsupported("CSHARP", "GPU kernel launch", siteOf(program, row.origin));
            }
        }
    }
    if (program.main === null) {
        if (options.internalOnly) return new Selection(null, false, move(reach));
        const rows = publications(program, entries);
        if (is<Refusal>(rows)) return rows;
        let library = new Selection(null, false, move(reach));
        library.publications = move(rows);
        return move(library);
    }
    const main = rowAt(entries, 0).instance;
    const instance = program.rows.instances.at(main);
    const result = instance.signature.result;
    const waits = program.types.kind(result).same(kindTask);
    if (!program.types.kind(waits ? program.types.argument(result, 0) : result).same(kindVoid) || instance.signature.inputs.count !== 0) {
        return unsupported("CSHARP", "entry other than main(): void or Task<void>", siteOf(program, instance.origin));
    }
    return new Selection(main.position, waits, move(reach));
}
