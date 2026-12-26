import { Id } from "@base/identity/id";
import { invalidRange, isUint32 } from "@platform/core";
import type { Entry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { emitProject, type CSharpEmission } from "./project/emission.js";
import { CSharpOptions } from "./selection/options.js";

export function createOptions(): CSharpOptions { return new CSharpOptions(); }

export function selectEntry(options: mut<CSharpOptions>, entry: uint32): void {
    if (!isUint32(entry)) invalidRange("Invalid position");
    options.entries.append(new Id<Entry>(entry));
}

export function emitCSharp(program: Program, options: CSharpOptions): CSharpEmission {
    return emitProject(program, options);
}
