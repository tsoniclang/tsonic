import { rowAt } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Reach } from "@program/targets/reach";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import { kindVoid, kindTask } from "@types/domains/domains";
import type { CSharpOptions } from "./options.js";
import { selectExports } from "./exports.js";

export class Selection {
    readonly main: uint32;
    readonly waits: boolean;
    readonly reach: Reach;

    constructor(main: uint32, waits: boolean, reach: owned<Reach>) {
        this.main = main;
        this.waits = waits;
        this.reach = move(reach);
    }
}

export function selectProgram(program: Program, options: CSharpOptions): Selection | Refusal {
    const entries = selectExports(program, options);
    if (is<Refusal>(entries)) return entries;
    const main = rowAt(entries, 0).instance;
    const instance = program.rows.instances.at(main);
    const result = instance.signature.result;
    const waits = program.types.kind(result).same(kindTask);
    if (!program.types.kind(waits ? program.types.argument(result, 0) : result).same(kindVoid) || instance.signature.inputs.count !== 0) {
        return unsupported("CSHARP", "entry other than main(): void or Task<void>", siteOf(program, instance.origin));
    }
    return new Selection(main.position, waits, new Reach(program, entries));
}
