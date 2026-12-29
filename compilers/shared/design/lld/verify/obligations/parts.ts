/** [lld]
 * Owns: distributing the supports of a source to its parts
 * Excludes: the release lists
 */

import { design } from "../../design.js";
import { type Parts, Unpack, type UnpackList } from "../../core/operations/parts.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Ledger } from "../places/access.js";
import { type Lending, type SupportId } from "../state/supports.js";

export function shares(
    ledger: mut<Ledger>,
    held: Lending,
    row: Unpack | UnpackList,
    loans: mut<List<SupportId>>,
): void {
    design();
}

export function divide(ledger: mut<Ledger>, held: mut<Lending>, row: Parts, loans: List<SupportId>): void {
    design();
}
