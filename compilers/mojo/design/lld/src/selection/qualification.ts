import { design } from "../../design.js";
import type { TextIndex } from "@base/text/text-index";
import { type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { ModuleId } from "@source/project";

export function qualified(program: Program, module: ModuleId, name: string): string {
    design();
}

export function pathOf(packageInstance: string, module: string): string {
    design();
}

export function folders(known: mut<TextIndex>, path: string): void {
    design();
}

export function filePath(path: string): string {
    design();
}
