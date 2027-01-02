/** [lld]
 * Owns: The writable bound of a Mojo origin after ownership changes hands.
 * Excludes: Computing loans or lifetimes. The selected program supplies both.
 * Give each host binding and each result a vertex. From each new holder connect
 * back to every owned supplier, through alternatives, constructions, parameters
 * and returns. Spread the direct writes once, including through recursive calls.
 * A chain of transfers with no write leaves the input bound unchanged.
 */
import { design } from "../../../design.js";
import type { Layout } from "../../layout/layout.js";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { List } from "@platform/list";
import type { mut } from "@platform/core";
import type { Order } from "./order.js";

export function propagate(layout: Layout, hosts: Uint32Vector, rows: mut<List<Order>>): void {
    design();
}
