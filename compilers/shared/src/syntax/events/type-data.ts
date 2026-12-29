import { Siblings } from "../nodes/children.js";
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
    return new TypeApplication(parts.at(0), parts.from(1));
}

export function arrayType(parts: Children, construction: boolean): ArrayType {
    return new ArrayType(parts.at(0), parts.from(1), construction);
}

// If there is a default, it is the last part.
export function typeParameter(parts: Children, defaulted: boolean): TypeParameter {
    if (!defaulted) {
        return new TypeParameter(parts.at(0), parts.from(1), null);
    }
    return new TypeParameter(parts.at(0), new Siblings(1, parts.count - 2), parts.last());
}

export function signature(parts: Children): FunctionType {
    return new FunctionType(new Siblings(0, parts.count - 1), parts.last());
}

export function qualifiedType(parts: Children): QualifiedType {
    return new QualifiedType(parts.at(0));
}

export function unionType(parts: Children): UnionType {
    return new UnionType(parts.from(0));
}

export function groupedType(parts: Children): GroupedType {
    return new GroupedType(parts.at(0));
}

export function negativeArgument(parts: Children): NegativeArgument {
    return new NegativeArgument(parts.at(0));
}

export function sequence(parts: Children, role: SequenceRole): TypeSequence {
    return new TypeSequence(role, parts.from(0));
}
