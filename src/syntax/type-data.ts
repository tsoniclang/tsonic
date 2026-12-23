import { Siblings } from "./children.js";
import type { SequenceRole } from "./declaration-roles.js";
import type { Children } from "./events.js";
import { ArrayType, FunctionType, GroupedType, NegativeArgument, TypeApplication, TypeParameter, TypeSequence, UnionType } from "./type-syntax.js";

export function application(parts: Children): TypeApplication { return new TypeApplication(parts.at(0), parts.from(1)); }

export function arrayType(parts: Children): ArrayType { return new ArrayType(parts.at(0), parts.from(1)); }

export function typeParameter(parts: Children): TypeParameter { return new TypeParameter(parts.at(0), parts.from(1)); }

export function signature(parts: Children): FunctionType {
    return new FunctionType(new Siblings(0, parts.count - 1), parts.last());
}

export function unionType(parts: Children): UnionType { return new UnionType(parts.from(0)); }

export function groupedType(parts: Children): GroupedType { return new GroupedType(parts.at(0)); }

export function negativeArgument(parts: Children): NegativeArgument { return new NegativeArgument(parts.at(0)); }

export function sequence(parts: Children, role: SequenceRole): TypeSequence {
    return new TypeSequence(role, parts.from(0));
}
