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
