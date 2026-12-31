import { design } from "../../design.js";
import type { IndexedMethod } from "../tree/operator.js";

export class Indexed {
    clrList: boolean;
    array: boolean;
    fixed: boolean;
    span: boolean;
    viewItem: string;
    clone: string;
    policy: string;

    constructor() {
        design();
    }

    count(value: string): string {
        design();
    }
}

/** [lld] Emit the selected storage operation. For a counted block Reserve takes the checked capacity. Resize and ResizeFrom share Extend's growth rule before copying new elements. With no capacity use the checked length, otherwise use Capacity.Grow if needed. Shrink and explicit reserve retain their own semantics. */
export function listAction(row: IndexedMethod, layout: Indexed, args: string[], site: string): string {
    design();
}

export function sliceAction(row: IndexedMethod, layout: Indexed, args: string[], site: string): string {
    design();
}
