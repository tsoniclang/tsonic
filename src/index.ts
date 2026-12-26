import type { ExternalKey } from "@core/storage/key";
import { supply, qualified } from "./selection/names.js";
import { Id } from "@base/identity/id";
import { invalidRange, isUint32 } from "@platform/core";
import type { Entry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { selectProgram } from "./selection/modules.js";
import { emitProject, CSharpEmission } from "./project/emission.js";
import { CSharpOptions } from "./selection/options.js";

export function createOptions(): CSharpOptions { return new CSharpOptions(); }

export function selectEntry(options: mut<CSharpOptions>, entry: uint32): void {
    if (!isUint32(entry)) invalidRange("Invalid position");
    options.entries.append(new Id<Entry>(entry));
}

export function emitCSharp(program: Program, options: CSharpOptions): CSharpEmission {
    const selected = selectProgram(program, options);
    if (is<Refusal>(selected)) return new CSharpEmission(null, selected);
    return emitProject(program, options, selected);
}

// Bind one independently supplied module for an API consumer. A relative
// owner lives beside the generated module. The command uses global owners.
export function supplySource(program: Program, options: mut<CSharpOptions>, module: uint32, owner: string, source: string): void {
    if (!isUint32(module) || module >= program.rows.modules.count()) invalidRange("Invalid module");
    const path = qualified(owner);
    if (path === null) invalidRange("Invalid owner");
    let seen = new Set<string>();
    for (let i: uint32 = 0; i < program.rows.externals.count(); i += 1) {
        const row = program.rows.externals.at(new Id<ExternalKey>(i));
        if (row.module.position !== module || row.rules.described || !seen.add(row.rules.id)) continue;
        supply(options.names, row, path, source, false);
    }
}
