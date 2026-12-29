import { design } from "../../design.js";
import type { IndexedMethod } from "../tree/operator.js";

export class Indexed {
    clrList: boolean;
    array: boolean;
    fixed: boolean;
    span: boolean;
    viewItem: string;
    absence: string;
    present: string;
    clone: string;
    policy: string;

    constructor() {
        design();
    }

    count(value: string): string {
        design();
    }
}

export function listAction(row: IndexedMethod, layout: Indexed, args: string[], site: string): string {
    design();
}

export function sliceAction(row: IndexedMethod, layout: Indexed, args: string[], site: string): string {
    design();
}
