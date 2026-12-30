import { scalarChoices } from "../../types/formation/scalar-choices.js";
import { typeParameterCount } from "../../names/bindings/inputs.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { is, type uint32 } from "../../platform/core.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import type { Context } from "../context/context.js";

// A family reduced to one declaration must still diagnose an uncovered
// member at the call. A generic function accepting K itself needs no split.
export function scalarInput(context: Context, declaration: DeclarationId, position: uint32): boolean {
    const header = context.headers.at(declaration);
    if (!is<CallableHeader>(header)) {
        return false;
    }
    const types = context.headers.types();
    if (position >= types.parameterCount(header.signature)) {
        return false;
    }
    const type = types.parameterType(header.signature, position);
    for (let i: uint32 = 0; i < types.memberCount(type); i += 1) {
        const member = types.member(type, i);
        if (!types.open(member) && scalarChoices(types, context.declared(member)) !== null) {
            return true;
        }
    }
    return false;
}

function finite(context: Context, declaration: DeclarationId): boolean {
    const count = typeParameterCount(context.bindings.syntax(), context.bindings.definition(declaration));
    for (let i: uint32 = 0; i < count; i += 1) {
        const parameter = context.headers.types().parameterAt(declaration, i);
        if (parameter !== null && context.finite(parameter, false)) {
            return true;
        }
    }
    return false;
}

export function checksMembers(context: Context, declaration: DeclarationId, count: uint32): boolean {
    if (!finite(context, context.declaration)) {
        const parent = context.bindings.parent(context.declaration);
        if (parent === null || !finite(context, parent)) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        if (scalarInput(context, declaration, i)) {
            return true;
        }
    }
    return false;
}
