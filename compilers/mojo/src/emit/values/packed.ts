import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt, fieldName, needsUnits } from "../../layout/class.js";
import {
    runtimePacked,
    runtimePackedat,
    runtimePackedelement,
    runtimePackedfield,
    runtimePackedload,
} from "../../runtime/catalog.js";
import { Member, Specialize } from "../../tree/expression.js";
import { CountName, Type } from "../../tree/type.js";
import { applied2 } from "../adapters/apply.js";
import { type ExpressionId, integer, invoke1, invoke2, named, typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { valueType } from "../types/typing.js";
import { intrinsicInt } from "../../tree/intrinsic.js";
import { plainInvoke } from "../adapters/view.js";

// Lowering §37. Keep the byte displacement separate from the expression that reads a value.

// Mojo may retain the original type at an offset that is naturally
// aligned even under the cap. Its alignment must not raise the parent.
export function storage(link: mut<Link>, owner: TypeId, logical: uint32): Id<Type> | null {
    const plan = link.program.packed(owner);
    if (plan === null) {
        return null;
    }
    const field = plan.field(logical);
    if (!needsUnits(field, plan.alignment())) {
        return null;
    }
    const type = fieldAt(link.program, owner, logical).type;
    let inputs = new IdList<Type>();
    inputs.append(valueType(link, type));
    inputs.append(link.plain(new CountName(field.alignment)));
    inputs.append(link.plain(new CountName(field.size.word2)));
    inputs.append(link.plain(new CountName(field.size.word3)));
    const name = link.runtime(runtimePacked);
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(name, run));
}

export function packedInput(link: mut<Link>, owner: TypeId, logical: uint32, value: ExpressionId): ExpressionId {
    const type = storage(link, owner, logical);
    if (type === null) {
        return value;
    }
    const make = typeValue(link.tree, type);
    return invoke1(link.tree, make, value);
}

// x=a, one input of newObject. The constructor that takes every field packs it by itself.
export function fieldInput(link: mut<Link>, type: TypeId, position: uint32, value: ExpressionId): ExpressionId {
    if (link.names.constructors.whole(type) !== null) {
        return value;
    }
    const given = packedInput(link, type, position, value);
    return named(link.tree, fieldName(link.program, type, fieldAt(link.program, type, position).name), given);
}

export class PackedValue implements ImplicitlyCopyable {
    readonly root: ExpressionId;
    readonly offset: ExpressionId;
    readonly logical: Id<Type>;
    readonly value: ExpressionId;
    // Only a whole storage field can be initialized by assignment in a constructor.
    readonly whole: Id<Type> | null;

    constructor(link: mut<Link>, root: ExpressionId, offset: ExpressionId, type: TypeId, whole: Id<Type> | null) {
        this.root = root;
        this.offset = offset;
        this.whole = whole;
        this.logical = valueType(link, type);
        this.value = applied2(link, runtimePackedload, this.logical, root, offset);
    }
}

function physical(program: Program, type: TypeId, logical: uint32): uint32 {
    const plan = program.packed(type);
    if (plan === null) {
        return logical;
    }
    for (let i: uint32 = 0; i < plan.count(); i += 1) {
        if (plan.at(i).logical === logical) {
            return i;
        }
    }
    throw new Error("A packed projection needs a placed field");
}

// Nested fields keep their native interior padding. The native offset
// is by physical number, independent of the source spelling of a field.
export function insideField(
    link: mut<Link>,
    owner: TypeId,
    path: PackedValue,
    logical: uint32,
    type: TypeId,
): PackedValue {
    const index = physical(link.program, owner, logical);
    let inputs = new IdList<Type>();
    inputs.append(valueType(link, owner));
    inputs.append(link.plain(new CountName(index)));
    const name = link.runtime(runtimePackedfield);
    const run = link.tree.types.run(inputs);
    const callee = link.tree.addExpression(new Specialize(name, run));
    const offset = invoke1(link.tree, callee, path.offset);
    return new PackedValue(link, path.root, offset, type, null);
}

export function insideArray(link: mut<Link>, path: PackedValue, index: ExpressionId, type: TypeId): PackedValue {
    const element = valueType(link, type);
    const position = link.tree.form(index).literal ? index : plainInvoke(link, intrinsicInt, index);
    const offset = applied2(link, runtimePackedelement, element, path.offset, position);
    return new PackedValue(link, path.root, offset, type, null);
}

export function storedField(
    link: mut<Link>,
    owner: TypeId,
    logical: uint32,
    field: ExpressionId,
    type: TypeId,
): ExpressionId | PackedValue {
    const form = storage(link, owner, logical);
    if (form === null) {
        return field;
    }
    const start = integer(link.tree, 0);
    return new PackedValue(link, field, start, type, form);
}

export function updatePart(link: mut<Link>, path: PackedValue, type: Id<Type>, value: ExpressionId): ExpressionId {
    let inputs = new IdList<Type>();
    inputs.append(type);
    const run = link.tree.types.run(inputs);
    const put = link.tree.addExpression(new Member(path.root, "put", run));
    return invoke2(link.tree, put, path.offset, value);
}

export function packedLoan(link: mut<Link>, path: PackedValue, type: TypeId): ExpressionId {
    const logical = valueType(link, type);
    return applied2(link, runtimePackedat, logical, path.root, path.offset);
}
