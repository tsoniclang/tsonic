import type { Symbols } from "./types.js";
import { design } from "../../design.js";
import type { Struct } from "../tree/item.js";

/** [lld] Use the file spelling for field types. Follow the selected placement. Inline union payloads have typed fields. A separate union stores a single link to the active typed arm. Its ref projection names the field of that arm. Materialize only the selected arm on a checked copy or read from a loan. Preserve independent backing on copy, transfer on move and no allocation at tag zero. */
export function printType(item: Struct, members: string[] | null, symbols: Symbols): string {
    design();
}

/** [lld] Write target-only inline array widths and address helpers separately from source declarations. */
export function printLayouts(widths: Set<uint32>, rawAddress: boolean, views: string, compare: boolean): string {
    design();
}

/** [lld] Generate the same tag switch for a loan of a stored union and for a read snapshot of an evaluated union.
 * From keeps the supplied location with Loan.Field. Snapshot takes a readonly CLR input, selects one inline
 * field for Loan.Snapshot or projects the existing indirect payload with Loan.From. Tag zero returns default.
 * Keep the original tag even for an empty record. No reference to the input escapes.
 */
export function unionLoans(declarations: Struct[], products: Map<string, string>): string {
    design();
}

// Declare the chosen fields with concrete cell storage. End owned payloads through their cells. Borrowed fields never end the referent.
/** [lld] Typed CLR union members for disjoint handout-safe arms. Constructors and getters use the same payload fields as direct projections. */
export function unionMembers(
    lines: mut<string[]>,
    name: string,
    tags: uint32[],
    names: string[] | null,
    fields: string[],
): void {
    design();
}
