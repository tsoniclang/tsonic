import { design } from "../../design.js";
import type { Tree } from "../tree/tree.js";
import type { Struct } from "../tree/item.js";
import type { Routine } from "../tree/routine.js";
import type { Attribute } from "../tree/attribute.js";

/** [lld] Share the two-line MethodImpl attribute between explicit annotations, small union producers and the optional scalar factory. */
export function inlineHint(): string {
    design();
}

/** [lld] Print method notices above the declaration in source order. Retain the implicit inline hint only for unannotated direct small union producers with no storage, byref return, recursive, indirect or native calls. */
export function methodAttributes(lines: mut<string[]>, row: Routine): void {
    design();
}

export class Notices {
    readonly methods: Map<uint32, string>;
    readonly parameters: Map<string, string>;
    readonly types: Map<string, string>;

    constructor(tree: Tree, types: Struct[]) {
        design();
    }
}

/** [lld] Use the numeric printer for scalar arguments in constant context. */
export function attributes(rows: Attribute[], position: uint32 | null): string {
    design();
}
