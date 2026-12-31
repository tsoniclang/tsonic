/** [lld]
 * Owns: The loans that a call, an array, a closure or an interface value takes over from its inputs
 * Data and work: A value transferred out through a mutable input keeps
 *   the original dependencies of its stored loans. Do not add the input
 *   as a parent of moved contents. A reborrow still needs its parents.
 *   A position of an owned result protected by a no-source field
 *   cannot receive loans from the enclosing collection. Check the
 *   position on the result type even when the input places are pooled.
 * Excludes: Accesses
 */

import { design } from "../../design.js";
import type { IdList } from "../../base/identity/list.js";
import { type Call } from "../../core/operations/call.js";
import { type InputRun } from "../../core/bodies/inputs.js";
import type { Operation } from "../../core/operations/operation.js";
import type { Region } from "../../flow/regions.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type Ledger } from "./access.js";
import { type Lending, type SupportId } from "../state/supports.js";

export function join(ledger: mut<Ledger>, loans: mut<List<SupportId>>, position: uint32, support: SupportId): void {
    design();
}

export function collect(ledger: mut<Ledger>, held: Lending, cells: IdList<Region>, loans: mut<List<SupportId>>): void {
    design();
}

export function pooled(
    ledger: mut<Ledger>,
    held: Lending,
    inputs: InputRun,
    row: Operation,
    loans: mut<List<SupportId>>,
): void {
    design();
}

export function callLoans(ledger: mut<Ledger>, held: Lending, row: Call, loans: mut<List<SupportId>>): void {
    design();
}
