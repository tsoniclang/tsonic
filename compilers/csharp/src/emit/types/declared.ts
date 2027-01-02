import { payloadOf } from "../../layout/generic/spelling.js";
// The type of every value in a body, spelled with the parameters of the function that is written.
import { Id } from "@base/identity/id";
import type { ExpressionRef } from "@core/bodies/structure";
import type { InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";
import type { Definitions } from "@program/targets/definitions";
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { openArm, openField } from "../../layout/application.js";
import { fieldRun } from "../../layout/class.js";
import { optionalLoan, unionLoan, wholeUnion, lendsOptional, bindingLoan } from "../../layout/loan.js";
import { Scopes, Written } from "../../layout/scopes.js";
import type { Shapes } from "../../layout/size.js";
import { itemType, slotType } from "../../layout/typing.js";
import { tagged } from "../../layout/union.js";
import type { Type } from "../../tree/type.js";

// A nested function and a body for one application have closed types only.
export function openBody(shapes: Shapes, body: SelectedBody): Id<InstanceKey> | null {
    const id = body.id;
    return is<Id<InstanceKey>>(id) && shapes.table.routines.open(body.number) ? id : null;
}

export function expressionType(shapes: Shapes, scopes: Scopes, body: SelectedBody, ref: ExpressionRef): Type {
    const id = openBody(shapes, body);
    const declared = id === null ? null : shapes.table.definitions.expression(id, ref);
    return slotType(shapes, scopes, new Written(declared, body.expression(ref).type, 0));
}

export function bindingType(shapes: Shapes, scopes: Scopes, body: SelectedBody, row: Binding): Type {
    const declared = openBody(shapes, body) === null ? null : row.declared;
    return slotType(shapes, scopes, new Written(declared, row.type, 0));
}

// .NET alone reclaims a value without an end: a class that holds only numbers, texts and such classes. Where the
// declaration names a parameter, another application of the same body can have an end to run.
export function hasEnd(shapes: Shapes, body: SelectedBody, type: TypeId, declared: TypeId | null): boolean {
    if (shapes.table.released.at(type.position) !== 0) {
        return true;
    }
    return declared !== null && shapes.program.types.open(declared) && openBody(shapes, body) !== null;
}

export function expressionEnds(shapes: Shapes, body: SelectedBody, ref: ExpressionRef): boolean {
    const id = openBody(shapes, body);
    const declared = id === null ? null : shapes.table.definitions.expression(id, ref);
    return hasEnd(shapes, body, body.expression(ref).type, declared);
}

// The same value where a container or a task holds it. It has no T? of C# there: Maybe<string>.
export function expressionItem(shapes: Shapes, scopes: Scopes, body: SelectedBody, ref: ExpressionRef): Type {
    const id = openBody(shapes, body);
    const declared = id === null ? null : shapes.table.definitions.expression(id, ref);
    return itemType(shapes, scopes, new Written(declared, body.expression(ref).type, 0));
}

export function resultOf(shapes: Shapes, scopes: Scopes, body: SelectedBody): Type {
    const id = openBody(shapes, body);
    const declared = id === null ? null : shapes.table.definitions.result(id);
    return slotType(shapes, scopes, new Written(declared, body.signature.result.type, 0));
}

// One body returns the parameter of its declaration for every argument, so it lends a union as it lends any other value.
export function lendsParameter(shapes: Shapes, body: SelectedBody): boolean {
    const id = openBody(shapes, body);
    const program: borrow<Program> = shapes.program;
    const declared = id === null ? null : shapes.table.definitions.result(id);
    return declared !== null && is<Variable>(program.types.at(declared).shape);
}

// The declaration behind a type that is already spelled.
export function writtenOf(type: Type, closed: TypeId): Written {
    const declared = type.declared;
    return new Written(declared === null ? null : new Id<TypeRow>(declared), closed, type.scope);
}

// An alternative of a union, as the alias of the union writes it.
export function armSlot(shapes: Shapes, scopes: mut<Scopes>, receiver: Written, arm: TypeId): Type {
    const program: borrow<Program> = shapes.program;
    const union = scopes.resolved(program, shapes.table.definitions, receiver);
    const payload = payloadOf(program, union);
    if (payload !== null && payload.type.same(arm)) {
        return slotType(shapes, scopes, payload);
    }
    if (shapes.table.generics.form(union.type) === null) {
        return slotType(shapes, scopes, union.closed(arm));
    }
    const definitions: borrow<Definitions> = shapes.table.definitions;
    const declared = union.declared === null ? null : definitions.arm(union.declared, arm);
    if (declared !== null) {
        return slotType(shapes, scopes, new Written(declared, arm, union.scope));
    }
    const open = openArm(program, definitions, union.type, arm);
    const scope = scopes.enter(union);
    return slotType(shapes, scopes, new Written(open, arm, scope));
}

// A field of an application has the type that its declaration gives it, in the scope of that application.
export function fieldSlot(shapes: Shapes, scopes: mut<Scopes>, receiver: Written, position: uint32): Type {
    const program: borrow<Program> = shapes.program;
    const owner = scopes.resolved(program, shapes.table.definitions, receiver);
    const field = program.field(program.at(fieldRun(program, owner.type), position));
    if (shapes.table.generics.form(owner.type) === null) {
        return storedField(shapes, slotType(shapes, scopes, owner.closed(field.type)), owner.type, position);
    }
    const open = openField(program, shapes.table.definitions, owner.type, position);
    const written = new Written(open, field.type, scopes.enter(owner));
    return storedField(shapes, slotType(shapes, scopes, written), owner.type, position);
}

// How a field holds its value: the value itself, a loan or the cell of a loan.
export function storedField(shapes: Shapes, type: Type, owner: TypeId, position: uint32): Type {
    const program: borrow<Program> = shapes.program;
    const id = program.at(fieldRun(program, owner), position);
    const field = program.field(id);
    const descriptor =
        !type.optional &&
        !type.nullable() &&
        field.content.read() &&
        tagged(program, field.type) &&
        !wholeUnion(shapes.selected.unions.field(id));
    const absent = lendsOptional(type) && field.content.read();
    let value = absent ? optionalLoan(type) : descriptor ? unionLoan(type) : type;
    value.borrowed = field.content.read() && bindingLoan(value);
    value.address = !value.borrowed && !descriptor && !value.view && !field.content.owned();
    value.cell = shapes.table.loanCells.contains(id.position);
    return value;
}

// The elements of a list, a slice or an array, and the value in a cell.
export function itemSlot(shapes: Shapes, scopes: Scopes, container: Type, element: TypeId): Type {
    const program: borrow<Program> = shapes.program;
    const owner = container.closed;
    const declared = container.declared;
    const open = declared === null ? null : new Id<TypeRow>(declared);
    if (owner === null || open === null || !program.types.open(open)) {
        return itemType(shapes, scopes, new Written(null, element, container.scope));
    }
    // The list of a slot `T[] | null`, or the list that an application gives to a parameter.
    const written = new Written(open, new Id<TypeRow>(owner), container.scope);
    const list = scopes.resolved(program, shapes.table.definitions, payloadOf(program, written) ?? written);
    const source = list.declared;
    if (source === null || !program.types.open(source)) {
        return itemType(shapes, scopes, new Written(null, element, list.scope));
    }
    const carrier = program.types.carrier(source);
    const part = carrier === null ? program.types.argument(source, 0) : carrier.element;
    return itemType(shapes, scopes, new Written(part, element, list.scope));
}
