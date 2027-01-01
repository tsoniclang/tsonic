/** [lld]
 * Owns: The type of Rust for a closed type.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import { type NumericDomain } from "@names/declarations/standard";
import { type Kind } from "@types/domains/domains";
import { Type } from "../tree/type.js";

/** [lld] The owner of a string is String in every product, aggregate and generic application. */
export function scalarType(kind: Kind): Type | null {
    design();
}

export function numericType(domain: NumericDomain): Type | null {
    design();
}
