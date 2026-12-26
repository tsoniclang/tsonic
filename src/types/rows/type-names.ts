import type { NumericKind, TypeKind } from "../../platform/vocabulary.js";
import type { NumericDomain } from "../../names/declarations/standard.js";
import { type Kind, labelOf } from "../domains/domains.js";

export type { NumericKind, TypeKind } from "../../platform/vocabulary.js";

export function numericName(domain: NumericDomain): NumericKind { return domain.label(); }
export function typeName(kind: Kind): TypeKind { return labelOf(kind); }
