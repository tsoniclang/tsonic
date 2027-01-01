/** [lld]
 * Owns: Native calls and callback selection.
 * Identify a failing native result conversion with the linked path and requested conversion.
 * Get the primary word of each synthetic role from shared.
 * Share a native bridge only with the proof retained in Definitions. Abstract over its declaring type, preserving the link, safety acknowledgement, receiver, result loans and failure boundary.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { RustOptions } from "../../selection/options.js";
import type { ExternalId } from "@core/storage/key";
import { type mut } from "@platform/core";
import { Refusal } from "@program/targets/refusal";
import { type Link } from "../../selection/links.js";
import type { Tree } from "../../tree/tree.js";
import { Forms } from "../types/typing.js";

/** [lld] Bind one selected provider. A native loan of the exact String owner takes &String as recorded at input selection. A slice read takes &str. A copied String field borrows the field and creates the returned owner once. Give the Rust bridge its selected caller parameter. Forward the parameter to the provider only for the declared native effect. Give a callback with a fresh region token its selected value caller after the token. Preserve the closed ArrowForm of a boxed job or worker through printing. Keep native iterator conversion at the declared result, using the same cursor for every request and close. */
/** [lld] Every retained callback input, including an optional callback, uses the same permanent lifetime as its installation. The immediate registration remains bounded. */
export function foreign(
    tree: mut<Tree>,
    forms: Forms,
    id: ExternalId,
    options: RustOptions,
    link: Link | null,
): Refusal | null {
    design();
}
