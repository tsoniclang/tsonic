/** [lld]
 * Owns: What a pin ends, and how it holds its place
 * Excludes: Accesses, findings
 */

import { design } from "../../design.js";
import type { mut } from "../../platform/core.js";
import type { Ledger } from "./access.js";
import { type Reach } from "../state/entries.js";
import { type Lending, type SupportId } from "../state/supports.js";

export function hold(ledger: mut<Ledger>, held: mut<Lending>, reach: Reach): SupportId {
    design();
}
