import type { Symbols } from "./types.js";
import { design } from "../../design.js";
import type { Struct } from "../tree/item.js";

/** [lld] Use the file spelling for field types. Follow the selected placement. Inline union payloads have typed fields. A separate union stores a single link to the active typed arm. Its ref projection names the field of that arm. Materialize only the selected arm on a checked copy or read from a loan. Preserve independent backing on copy, transfer on move and no allocation at tag zero. */
/** [lld] Store the fields of a separate record in a single strongly typed CLR box. Each ref projection goes to the same storage, and a cleared record has no box. Noncopyable payloads need only value access to their tag and reference, never to their inline fields. */
/** [lld] List admitted nominal interfaces beside any native storage policy before type constraints. */
/** [lld] Implement StoredValue.Duplicate and StoredValue.Release explicitly on the value. Keep valid overloads of storage helpers on the receiver. */
/** [lld] Declare the unique conversion or named factory on the union. Reuse the ordinary typed constructor of a pattern union. Indirect storage creates one active payload. Inline storage initializes one selected slot. */
// Use the allocated suffix of the declaring layout on the generated storage members of both records and unions.
/** [lld] Print one readonly storage declaration, matching its scalar fields in order. Convert by field copy without invoking user construction. */
export function printStored(item: Struct, symbols: Symbols): string {
    design();
}

/** [lld] Preserve the authored type of a projected value through typed accessors over the closed storage. Never take the address of the result. */
export function printType(item: Struct, members: string[] | null, symbols: Symbols): string {
    design();
}

/** [lld] Write target-only inline array widths and address helpers separately from source declarations. */
export function printLayouts(widths: Set<uint32>, rawAddress: boolean, views: string, compare: boolean): string {
    design();
}

/** [lld] Generate the same tag switch for a loan of a stored union and for a read snapshot of an evaluated union.
 * From keeps the supplied location with Loan.Field. A fixed scalar payload selected for value transfer has no address demand. Snapshot its logical value for either entry, never take a reference to its conversion property. Snapshot takes a readonly CLR input, selects one inline
 * field for Loan.Snapshot or projects the existing indirect payload with Loan.From. Tag zero returns default.
 * Keep the original tag even for an empty record. No reference to the input escapes.
 */
export function unionLoans(declarations: Struct[], symbols: Symbols): string {
    design();
}

// Declare the chosen fields with concrete cell storage. End owned payloads through their cells. Borrowed fields never end the referent.
/** [lld] Typed CLR union members for disjoint handout-safe arms. Constructors and getters use the same payload fields as direct projections. Print the Value switch with one arm per line and the absence fallback last. */
export function unionMembers(
    lines: mut<string[]>,
    name: string,
    tags: string[],
    names: string[] | null,
    fields: string[],
): void {
    design();
}
