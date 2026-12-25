import { is } from "../../platform/core.js";
import type { NumericKind, TypeKind } from "../../platform/vocabulary.js";
import { Library, NumericDomain } from "../../names/declarations/standard.js";
import type { Kind } from "../domains/domains.js";

export type { NumericKind, TypeKind } from "../../platform/vocabulary.js";

export function numericName(domain: NumericDomain): NumericKind { return domain.label; }

export function typeName(kind: Kind): TypeKind {
    const value = kind.subject;
    if (is<Library>(value)) return value.name;
    if (is<NumericDomain>(value)) return numericName(value);
    return value.label;
}
