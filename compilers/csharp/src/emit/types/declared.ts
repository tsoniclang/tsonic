// The type of every value in a body. Shared gives the body with the parameters of its function in it, so each type is a
// term of the definition that is written.
import { Id } from "@base/identity/id";
import type { ExpressionRef } from "@core/bodies/structure";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";
import type { Definitions } from "@program/targets/definitions";
import { type PassingMode, type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { openArm, openField } from "../../layout/application.js";
import { fieldAt, fieldRun } from "../../layout/class.js";
import { entered } from "../../layout/generic/arguments.js";
import { type GenericForm } from "../../layout/generic/classes.js";
import { optionalLoan, unionLoan, wholeUnion, lendsOptional, bindingLoan } from "../../layout/loan.js";
import { payloadOf, type Scopes, Written } from "../../layout/scopes.js";
import type { Shapes } from "../../layout/size.js";
import { itemType, named, slotType } from "../../layout/typing.js";
import { absence, tagged } from "../../layout/union.js";
import type { Type } from "../../tree/type.js";

export function expressionType(shapes: Shapes, scopes: mut<Scopes>, body: SelectedBody, ref: ExpressionRef): Type {
    return slotType(shapes, scopes, new Written(body.expression(ref).type, 0));
}

export function bindingType(shapes: Shapes, scopes: mut<Scopes>, row: Binding): Type {
    return slotType(shapes, scopes, new Written(row.type, 0));
}

// .NET alone reclaims a value without an end: a class that holds only numbers, texts and such classes. A value behind a
// parameter of the function can have an end in one of the applications.
export function hasEnd(shapes: Shapes, type: TypeId): boolean {
    return shapes.program.types.open(type) || shapes.table.released.at(type.position) !== 0;
}

// The same value where a container or a task holds it. It has no T? of C# there: Maybe<string>.
export function expressionItem(shapes: Shapes, scopes: mut<Scopes>, body: SelectedBody, ref: ExpressionRef): Type {
    return itemType(shapes, scopes, new Written(body.expression(ref).type, 0));
}

export function resultOf(shapes: Shapes, scopes: mut<Scopes>, body: SelectedBody): Type {
    return slotType(shapes, scopes, new Written(body.signature.result.type, 0));
}

// The one body returns the parameter of its declaration for every argument, so it lends a union as any other value.
export function lendsParameter(shapes: Shapes, body: SelectedBody): boolean {
    return is<Variable>(shapes.program.types.at(body.signature.result.type).shape);
}

// The term behind a type that is already spelled. A type that the writer made itself has the term of the body.
export function writtenOf(type: Type, own: TypeId): Written {
    const term = type.term;
    return term === null ? new Written(own, 0) : new Written(new Id<TypeRow>(term), type.scope);
}

// An alternative of a union, as the alias of the union writes it. `from` and `arm` are the types that the body has.
export function armSlot(shapes: Shapes, scopes: mut<Scopes>, receiver: Written, arm: TypeId, from: TypeId): Type {
    const program: borrow<Program> = shapes.program;
    const definitions: borrow<Definitions> = shapes.table.definitions;
    const union = named(shapes, scopes, receiver);
    const payload = payloadOf(program, union);
    if (payload !== null && !absence(program, arm)) {
        return slotType(shapes, scopes, payload);
    }
    if (shapes.table.generics.form(union.type) !== null) {
        const known = shapes.table.generics.product(from) === shapes.table.generics.product(union.type);
        const open = openArm(program, definitions, known ? from : union.type, arm);
        const scope = entered(shapes, scopes, union);
        return slotType(shapes, scopes, new Written(open, scope));
    }
    const own =
        union.scope === 0
            ? arm
            : (definitions.arm(union.type, from, arm) ?? definitions.arm(union.type, receiver.type, arm) ?? arm);
    return slotType(shapes, scopes, union.part(own));
}

// A field of an application has the type that its declaration gives it, in the scope of that application.
export function fieldSlot(shapes: Shapes, scopes: mut<Scopes>, receiver: Written, position: uint32): Type {
    const program: borrow<Program> = shapes.program;
    const whole = named(shapes, scopes, receiver);
    const owner = payloadOf(program, whole) ?? whole;
    const scope = shapes.table.generics.form(owner.type) === null ? owner.scope : entered(shapes, scopes, owner);
    return declaredField(shapes, scopes, new Written(owner.type, scope), position);
}

// The field in the scope of its own declaration.
export function declaredField(shapes: Shapes, scopes: mut<Scopes>, owner: Written, position: uint32): Type {
    const open = openField(shapes.program, shapes.table.definitions, owner.type, position);
    const type = slotType(shapes, scopes, new Written(open, owner.scope));
    return storedField(shapes, type, tagged(shapes.program, open), new Place(owner.type, position));
}

class Place implements ImplicitlyCopyable {
    readonly owner: TypeId;
    readonly position: uint32;

    constructor(owner: TypeId, position: uint32) {
        this.owner = owner;
        this.position = position;
    }
}

// How a field holds its value: the value itself, a loan or the cell of a loan. The declaration says it once for all its
// applications, so a closed one answers for an open one.
function storedField(shapes: Shapes, type: Type, union: boolean, place: Place): Type {
    const program: borrow<Program> = shapes.program;
    const form: borrow<GenericForm | null> = shapes.table.generics.form(place.owner);
    const id = program.at(fieldRun(program, form === null ? place.owner : form.type), place.position);
    const field = program.field(id);
    const descriptor =
        !type.optional &&
        !type.nullable() &&
        field.content.read() &&
        union &&
        !wholeUnion(shapes.selected.unions.field(id));
    const absent = lendsOptional(type) && field.content.read();
    let value = absent ? optionalLoan(type) : descriptor ? unionLoan(type) : type;
    value.borrowed = field.content.read() && bindingLoan(value);
    value.address = !value.borrowed && !descriptor && !value.view && !field.content.owned();
    value.cell = shapes.table.loanCells.contains(id.position);
    return value;
}

// The elements of a list, a slice or an array, and the value in a cell. The element is a term of the body.
export function itemSlot(shapes: Shapes, scopes: mut<Scopes>, container: Type, element: TypeId): Type {
    const program: borrow<Program> = shapes.program;
    const whole = named(shapes, scopes, writtenOf(container, element));
    const list = payloadOf(program, whole) ?? whole;
    const carrier = program.types.carrier(list.type);
    if (container.term === null || (carrier === null && program.types.argumentCount(list.type) === 0)) {
        return itemType(shapes, scopes, new Written(element, 0));
    }
    return itemType(
        shapes,
        scopes,
        list.part(carrier === null ? program.types.argument(list.type, 0) : carrier.element),
    );
}

// The type of a local value, as the body names it.
export function localType(shapes: Shapes, scopes: mut<Scopes>, type: TypeId): Type {
    return slotType(shapes, scopes, new Written(type, 0));
}

// A field as its declaration says it for all applications of the class.
export function declaredContent(shapes: Shapes, owner: TypeId, position: uint32): PassingMode {
    const form: borrow<GenericForm | null> = shapes.table.generics.form(owner);
    return fieldAt(shapes.program, form === null ? owner : form.type, position).content;
}

// The type of a field as the body names it. `own` is the type that the body gives the value, for a field with a parameter.
export function fieldType(shapes: Shapes, owner: TypeId, position: uint32, own: TypeId): TypeId {
    const program: borrow<Program> = shapes.program;
    if (!program.types.open(owner)) {
        return fieldAt(program, owner, position).type;
    }
    const declared = openField(program, shapes.table.definitions, owner, position);
    return program.types.open(declared) ? own : declared;
}
