import type { TypeKind } from "../../platform/vocabulary.js";
import { type Kind, labelOf } from "../domains/domains.js";

export type { NumericKind, TypeKind } from "../../platform/vocabulary.js";

export function typeName(kind: Kind): TypeKind {
    return labelOf(kind);
}
