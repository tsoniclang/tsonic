import { Siblings } from "../nodes/children.js";
import type { SequenceRole } from "../tokens/declaration-roles.js";
import type { Children } from "./events.js";
import {
    ArrayType,
    FunctionType,
    GroupedType,
    NegativeArgument,
    ConditionalType,
    Entry,
    Inferred,
    IntersectionType,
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
export function typeParameter(parts: Children, defaulted: boolean, output: boolean): TypeParameter {
    if (!defaulted) {
        return new TypeParameter(parts.at(0), parts.from(1), null, output);
    }
    return new TypeParameter(parts.at(0), new Siblings(1, parts.count - 2), parts.last(), output);
}

export function signature(parts: Children): FunctionType {
    return new FunctionType(new Siblings(0, parts.count - 1), parts.last());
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

export function entry(parts: Children, named: boolean): Entry {
    return new Entry(named ? parts.at(0) : null, parts.last());
}

export function conditional(parts: Children): ConditionalType {
    return new ConditionalType(parts.at(0), parts.at(1), parts.at(2), parts.at(3));
}

export function inferred(parts: Children, restricted: boolean): Inferred {
    return new Inferred(parts.at(0), restricted ? parts.last() : null);
}

export function intersection(parts: Children): IntersectionType {
    return new IntersectionType(parts.from(0));
}
