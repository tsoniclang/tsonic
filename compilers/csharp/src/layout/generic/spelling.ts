import { Written } from "../scopes.js";
import { applied, inlineCount, fieldRun, ownStruct } from "../class.js";
import { argumentsOf, formKey, openField } from "../application.js";
import { carrierBlock, carrierUnsafeCell } from "@types/rows/carrier";
import { ClassType, ConstructorType, StaticValue, Variable, type TypeId } from "@types/rows/type-rows";
import { kindArray, kindCallable, kindUnion } from "@types/domains/domains";
import { optionalPayload } from "@program/types/type-contents";
import type { Definitions } from "@program/targets/definitions";
import type { Program } from "@program/rows/program";
import type { Limits } from "./loading.js";
// Which types C# can write with parameters.
// C# has parameters for types only. A static value and a type function choose a second body of a method.
export function typed(program: Program, actual: TypeId): boolean {
    const shape = program.types.at(actual).shape;
    return !is<StaticValue | ConstructorType>(shape);
}

// Whether the native form of the type can be written with the parameters in it. The size of a fixed array and the word of an
// atomic value depend on the argument.
export function spellable(program: Program, source: Definitions, limits: Limits, written: Written): boolean {
    const declared = written.declared;
    if (declared === null || !program.types.open(declared)) {
        return true;
    }
    const shape = program.types.at(declared).shape;
    if (is<Variable>(shape)) {
        return !limits.omits(shape.declaration.position, shape.position);
    }
    const payload = payloadOf(program, written);
    if (payload !== null) {
        return spellable(program, source, limits, payload);
    }
    const open = program.types.carrier(declared);
    const closed = program.types.carrier(written.type);
    if (closed !== null) {
        if (open === null || (!closed.kind.same(carrierBlock) && !closed.kind.same(carrierUnsafeCell))) {
            return false;
        }
        return spellable(program, source, limits, new Written(open.element, closed.element, 0));
    }
    const kind = program.types.kind(declared);
    if (kind.same(kindArray) || !kind.same(program.types.kind(written.type))) {
        return false;
    }
    // V17<sbyte> has its width in the name.
    if (inlineCount(program, written.type) !== null && program.types.open(program.types.argument(declared, 1))) {
        return false;
    }
    const use = argumentsOf(program, source, written);
    if (use.len() !== 0) {
        if (is<ClassType>(program.types.at(written.type).shape) && !is<ClassType>(program.types.at(declared).shape)) {
            return false;
        }
        for (const argument of use) {
            const written =
                typed(program, argument.actual.type) && !limits.omits(argument.declaration, argument.position);
            if (written && !spellable(program, source, limits, argument.actual)) {
                return false;
            }
            const inner = argument.actual.declared;
            if (inner !== null && limits.asking.refuses(program, argument.declaration, argument.position, inner)) {
                return false;
            }
        }
        return !extended(program, source, limits, written.type);
    }
    if (optionalPayload(program, written.type) !== null) {
        return false;
    }
    if (kind.same(kindCallable)) {
        for (let i: uint32 = 0; i < program.types.parameterCount(declared); i += 1) {
            const part = new Written(
                program.types.parameterType(declared, i),
                program.types.parameterType(written.type, i),
                0,
            );
            if (!spellable(program, source, limits, part)) {
                return false;
            }
        }
        const output = new Written(program.types.resultType(declared), program.types.resultType(written.type), 0);
        return spellable(program, source, limits, output);
    }
    // The alternatives of an open union without a name of its own are part of its name.
    if (!applied(program, declared)) {
        return !kind.same(kindUnion);
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(declared); i += 1) {
        const part = program.types.argument(declared, i);
        if (!spellable(program, source, limits, new Written(part, program.types.argument(written.type, i), 0))) {
            return false;
        }
    }
    return true;
}

// Whether the class needs extra parameters itself, so its name depends on more than its arguments.
function extended(program: Program, source: Definitions, limits: Limits, type: TypeId): boolean {
    if (!ownStruct(program, type)) {
        return false;
    }
    if (limits.hooks.contains(formKey(program, source, type))) {
        return true;
    }
    const fields = fieldRun(program, type);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = program.field(program.at(fields, i));
        const declared = openField(program, source, type, i);
        if (declared === null || !program.types.open(declared) || optionalPayload(program, declared) !== null) {
            continue;
        }
        const carrier = program.types.carrier(field.type);
        if (
            program.types.kind(declared).same(kindArray) ||
            (inlineCount(program, field.type) !== null && program.types.open(program.types.argument(declared, 1))) ||
            (carrier !== null && !carrier.kind.same(carrierBlock) && !carrier.kind.same(carrierUnsafeCell))
        ) {
            return true;
        }
    }
    return false;
}

// The V of `V | null`. Where V itself can be null, its closed type is the whole union.
export function payloadOf(program: Program, written: Written): Written | null {
    const closed = optionalPayload(program, written.type);
    const declared = written.declared;
    if (declared === null || !program.types.open(declared)) {
        return closed === null ? null : written.closed(closed);
    }
    const open = optionalPayload(program, declared);
    if (open === null) {
        return null;
    }
    return new Written(open, closed ?? written.type, written.scope);
}
