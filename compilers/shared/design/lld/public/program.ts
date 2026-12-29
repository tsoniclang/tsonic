/** [lld]
 * Owns: `ModuleRow`, `EntryRow` and the shared failure selection for the command under part 24
 * Excludes: target-specific interpretations of the program
 */

import { design } from "../design.js";
import { type uint32 } from "../platform/core.js";
import { type List } from "../platform/list.js";
import type { Entry, Module } from "../program/rows/boundary.js";
import type { Program } from "../program/rows/program.js";

export class ModuleRow {
    readonly instance: string;
    readonly module: string;
    readonly path: string;

    constructor(module: Module) {
        design();
    }
}

export class EntryRow {
    readonly root: uint32;
    readonly name: string;

    constructor(entry: Entry) {
        design();
    }
}

export function moduleRows(program: Program): List<ModuleRow> {
    design();
}

export function entryRows(program: Program): List<EntryRow> {
    design();
}
