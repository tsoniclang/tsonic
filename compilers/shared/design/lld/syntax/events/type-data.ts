/** [lld]
 * Data and work: Place type edges and ordered argument runs
 * Excludes: interpreting children or binding
 */

import { design } from "../../design.js";
import type { SequenceRole } from "../tokens/declaration-roles.js";
import type { Children } from "./events.js";
import {
    ArrayType,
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

export function typeParameter(parts: Children, defaulted: boolean): TypeParameter {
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
