import { design } from "../../design.js";
import { type List } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import { Refusal } from "@program/targets/refusal";
import type { Program } from "@program/rows/program";
import type { ModuleId } from "@source/project";
import { type mut } from "@platform/core";

export class ExportedNames {
    constructor() {
        design();
    }

    has(module: ModuleId, name: string): boolean {
        design();
    }

    take(this: mut<ExportedNames>, module: ModuleId, name: string): boolean {
        design();
    }
}

export function callable(name: string): boolean {
    design();
}

export function checkExportNames(program: Program, entries: List<Entry>): Refusal | null {
    design();
}
