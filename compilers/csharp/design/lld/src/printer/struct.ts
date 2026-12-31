import { design } from "../../design.js";
import type { Struct } from "../tree/item.js";

/** [lld] Follow the selected placement. Inline union payloads have typed fields. A separate union stores a single link to the active typed arm. Its ref projection names the field of that arm. Materialize only the selected arm on a checked copy or read from a loan. Preserve independent backing on copy, transfer on move and no allocation at tag zero. */
export function printTypes(
    declarations: Struct[],
    widths: Set<uint32>,
    rawAddress: boolean,
    views: string,
    compare: boolean,
): string {
    design();
}

export function unionLoans(declarations: Struct[]): string {
    design();
}

// Declare the chosen fields with concrete cell storage. End owned payloads through their cells. Borrowed fields never end the referent.
/** [lld] Typed CLR union members for disjoint handout-safe arms. Constructors and getters use the same payload fields as direct projections. */
export function unionMembers(
    lines: mut<string[]>,
    name: string,
    tags: uint32[],
    fields: string[],
    nested: boolean,
): void {
    design();
}
