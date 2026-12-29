/** [lld]
 * Owns: Native calls and callback selection.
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

export function foreign(
    tree: mut<Tree>,
    forms: Forms,
    id: ExternalId,
    options: RustOptions,
    link: Link | null,
): Refusal | null {
    design();
}
