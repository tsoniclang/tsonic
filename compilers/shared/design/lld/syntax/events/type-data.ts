/** [lld]
 * Data and work: Place type edges and ordered argument runs
 * Excludes: interpreting children or binding
 * Read a label before its entry, a capture before its restriction, and all four children of a conditional before finishing the row. Preserve the out token on its parameter.
 */

import { design } from "../../design.js";
import type { SequenceRole } from "../tokens/declaration-roles.js";
import type { Children } from "./events.js";
import {
    ArrayType,
    ConditionalType,
    Entry,
    Inferred,
    IntersectionType,
    FunctionType,
    GroupedType,
    NegativeArgument,
    QualifiedType,
    TypeApplication,
    TypeParameter,
    TypeSequence,
    UnionType,
} from "../nodes/type-syntax.js";

export function application(parts: Children): TypeApplication {
    design();
}

export function arrayType(parts: Children, construction: boolean): ArrayType {
    design();
}

export function typeParameter(parts: Children, defaulted: boolean, output: boolean): TypeParameter {
    design();
}

export function signature(parts: Children): FunctionType {
    design();
}

export function qualifiedType(parts: Children): QualifiedType {
    design();
}

export function unionType(parts: Children): UnionType {
    design();
}

export function groupedType(parts: Children): GroupedType {
    design();
}

export function negativeArgument(parts: Children): NegativeArgument {
    design();
}

export function sequence(parts: Children, role: SequenceRole): TypeSequence {
    design();
}

export function entry(parts: Children, named: boolean): Entry {
    design();
}

export function conditional(parts: Children): ConditionalType {
    design();
}

export function inferred(parts: Children, restricted: boolean): Inferred {
    design();
}

export function intersection(parts: Children): IntersectionType {
    design();
}
