/** [lld]
 * Owns: Callback adapters for the supplied invocation and release obligations.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import { design } from "../../design.js";
import type { External } from "@program/rows/boundary";
import { type mut, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Link, Links, Providers } from "./links.js";
import type { Layout } from "../layout/layout.js";

export const once = "once(direct)";

export function workerContract(row: External, index: uint32): boolean {
    design();
}

/** [lld] Validate native callback conventions for all selected providers. Bind per-call suppliers from Invocation in the call writer. */
export function callbacks(
    program: Program,
    layout: mut<Layout>,
    providers: Providers,
    rows: List<Link | null>,
    links: Links,
): Refusal | null {
    design();
}
