import { design } from "../design.js";
import { type Operand } from "../tree/expression.js";
import { type Struct } from "../tree/item.js";
import { Imports } from "../tree/names.js";
import type { SourceFiles } from "../tree/tree.js";

export function supportDirectives(modules: SourceFiles): string {
    design();
}

export function importFields(files: mut<Map<uint32, Imports>>, modules: SourceFiles, item: Struct): void {
    design();
}

export function importInitializer(file: mut<Imports>, modules: SourceFiles, value: Operand): void {
    design();
}

export function runtimeHead(part: string): string {
    design();
}

export function importType(file: mut<Imports>, modules: SourceFiles, type: string): void {
    design();
}

export function bindMembers(
    files: mut<Map<uint32, Imports>>,
    modules: SourceFiles,
    classes: Map<string, string[]>,
): void {
    design();
}
