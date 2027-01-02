// The C# names of the types that need no layout, and the name of any type in a slot.
import {
    type Kind,
    kindAbsence,
    kindCallable,
    kindError,
    kindInterface,
    kindNever,
    kindString,
    kindVoid,
} from "@types/domains/domains";
import { bindingType, Type } from "../tree/type.js";
import { scalarName } from "./class.js";

export function plainType(kind: Kind): Type | null {
    if (kind.same(kindInterface) || kind.same(kindCallable)) {
        let binding = bindingType();
        binding.retained = true;
        return binding;
    }
    if (kind.same(kindString)) {
        return new Type("string");
    }
    if (kind.same(kindAbsence)) {
        return new Type("byte");
    }
    if (kind.same(kindError)) {
        return errorType();
    }
    if (kind.same(kindVoid) || kind.same(kindNever)) {
        return new Type("void");
    }
    const name = scalarName(kind);
    if (name === null) {
        return null;
    }
    let type = new Type(name);
    type.scalar = true;
    return type;
}

export function errorType(): Type {
    let type = new Type("global::Tsonic.Runtime.ErrorValue");
    type.failure = true;
    return type;
}

export function managedType(): Type {
    return new Type("object");
}

// The name of a type as an argument or as the type of a slot. A shared object is a handle there. The handle names the
// object, so that every class has a handle with its own end.
export function slotName(type: Type): string {
    return type.indirect ? `global::Tsonic.Runtime.Owner<global::Tsonic.Runtime.Cell<${type.keyword}>>` : type.keyword;
}
