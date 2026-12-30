import { design } from "../../design.js";
import type { Tree } from "../tree/tree.js";
import type { Struct } from "../tree/item.js";
import type { Routine } from "../tree/routine.js";
import type { Attribute } from "../tree/attribute.js";

export function automatic(row: Routine, scalarChoice: boolean): string {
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
