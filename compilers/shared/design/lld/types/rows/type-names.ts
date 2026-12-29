/** [lld]
 * Data and work: Display names for types and scalar domains
 * Excludes: equality by display name
 */

import { design } from "../../design.js";
import type { TypeKind } from "../../platform/vocabulary.js";
import { type Kind } from "../domains/domains.js";

export type { NumericKind, TypeKind } from "../../platform/vocabulary.js";

export function typeName(kind: Kind): TypeKind {
    design();
}
