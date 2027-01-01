import { parameterWord } from "../types/parameters.js";
import { type Id } from "@base/identity/id";
import { openField } from "../../layout/generic.js";
import { opens } from "../releases/ending.js";
import type { Field } from "@core/storage/layout";
import { Associated, PlaceType, type Type } from "../../tree/type.js";
import { Reference, Take } from "../../tree/expression.js";
import { IdList } from "@base/identity/list";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt, fieldRun } from "../../layout/class.js";
import { plainType } from "../../layout/shape.js";
import { type Binding, temporary } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicOptional } from "../../tree/intrinsic.js";
import { Destructure, Evaluate, Inferred } from "../../tree/statement.js";
import { projectField } from "../expressions/projection.js";
import {
    type ExpressionId,
    invoke,
    invoke0,
    member,
    method0,
    reference,
    take,
    typeValue,
} from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { contentType, separatePart, separateParts } from "../types/typing.js";
import { emptiedRecord, movedOut } from "./moved.js";

// The name of the method that gives up every field at once. Device code has none.
function consuming(frame: Frame, type: TypeId): string | null {
    return frame.link.inDevice() ? null : frame.link.names.methods.transfer(type);
}

// In a body with parameters a field of a parameter type only moves, though its type here can be a number.
function partPasses(frame: Frame, type: TypeId, position: uint32): boolean {
    const declared = openField(frame.link.program, frame.link.names.families.source, type, position);
    return opens(frame.link, declared) && fieldAt(frame.link.program, type, position).content.owned();
}

// The name of the object that gives up its fields.
function ownerName(frame: Frame, owner: ExpressionId): Id<Binding> {
    const row = frame.link.tree.expressions.at(owner);
    const place = is<Take>(row) ? frame.link.tree.expressions.at(row.place) : row;
    if (!is<Reference>(place)) {
        throw new Error("An object that gives up its fields has a name");
    }
    return place.binding;
}

// row.K for a field of a parameter type, because a condition of the method changes type_of(row.key). Otherwise type_of(row.key).
function partType(
    frame: mut<Frame>,
    type: TypeId,
    field: Field,
    declared: TypeId | null,
    owner: Id<Binding>,
): Id<Type> {
    const word = declared === null ? null : parameterWord(frame.link, type, declared);
    if (word === null) {
        const name = frame.link.names.structs.field(type, field.name);
        return frame.link.plain(new PlaceType(owner, name, false));
    }
    const value = frame.link.plain(owner);
    return frame.link.plain(new Associated(value, word));
}

// Both checked unpacks and permanent field splits use this one consuming call.
export function bindParts(
    frame: mut<Frame>,
    type: TypeId,
    owner: ExpressionId,
    name: string,
    bindings: IdList<Binding>,
): void {
    const separate = separateParts(frame.link, type);
    let inputs = new IdList<Expression>();
    let taken = new IdList<Binding>();
    let results = new IdList<Binding>();
    for (let i: uint32 = 0; i < bindings.count(); i += 1) {
        const field = fieldAt(frame.link.program, type, i);
        if (partPasses(frame, type, i)) {
            frame.link.tree.markPassing(bindings.at(i));
        }
        if (separate && separatePart(frame.link, type, i)) {
            const binding = frame.link.localName(field.name);
            const declared = openField(frame.link.program, frame.link.names.families.source, type, i);
            const given = ownerName(frame, owner);
            const form = opens(frame.link, declared)
                ? partType(frame, type, field, declared, given)
                : contentType(frame.link, field.type, field.content);
            const optional = frame.link.typeOf1(intrinsicOptional, form);
            const make = typeValue(frame.link.tree, optional);
            const empty = invoke0(frame.link.tree, make);
            frame.statement(new Inferred(binding, empty, false));
            inputs.append(reference(frame.link.tree, binding));
            taken.append(bindings.at(i));
        } else {
            results.append(bindings.at(i));
        }
    }
    const method = member(frame.link.tree, owner, name);
    const call = invoke(frame.link.tree, method, inputs);
    if (results.count() === 0) {
        frame.statement(new Evaluate(call, true));
    } else if (results.count() === 1) {
        frame.statement(new Inferred(results.at(0), call, false));
    } else {
        const names = frame.link.tree.bindings.run(results);
        frame.statement(new Destructure(names, call));
    }
    // No checked assignment can fail between the call and the last take.
    for (let i: uint32 = 0; i < taken.count(); i += 1) {
        const input = inputs.at(i);
        const value = method0(frame.link.tree, input, "take");
        frame.statement(new Inferred(taken.at(i), value, false));
        const empty = take(frame.link.tree, input);
        const end = method0(frame.link.tree, empty, "deinit_assert_empty");
        frame.statement(new Evaluate(end, true));
    }
}

// var t_1, t_2 = row^.unpack()
export function ownedParts(frame: mut<Frame>, type: TypeId, object: ExpressionId): IdList<Expression> {
    const count = fieldRun(frame.link.program, type).count;
    const name = consuming(frame, type);
    let places = new IdList<Expression>();
    if (name === null) {
        for (let i: uint32 = 0; i < count; i += 1) {
            places.append(projectField(frame, type, i, object));
        }
    } else {
        let bindings = new IdList<Binding>();
        for (let i: uint32 = 0; i < count; i += 1) {
            const binding = frame.link.tree.bindings.add(temporary("part", 1));
            bindings.append(binding);
            places.append(reference(frame.link.tree, binding));
        }
        const owner = movedOut(frame.link, type, object);
        bindParts(frame, type, owner, name, bindings);
    }
    let values = new IdList<Expression>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const field = fieldAt(frame.link.program, type, i);
        const place = places.at(i);
        values.append(field.content.owned() ? movedOut(frame.link, field.type, place) : place);
    }
    return move(values);
}

// All fields have their new owners. What is left of the object ends nothing.
export function leaveParts(frame: mut<Frame>, type: TypeId, object: ExpressionId): void {
    if (consuming(frame, type) !== null) {
        return;
    }
    let empties = frame.link.layout.releasing.has(type);
    const count = fieldRun(frame.link.program, type).count;
    for (let i: uint32 = 0; i < count && !empties; i += 1) {
        const field = fieldAt(frame.link.program, type, i);
        empties = field.content.owned() && !plainType(frame.link.program, field.type);
    }
    if (empties) {
        const end = emptiedRecord(frame.link, type, object);
        frame.statement(end);
    }
}
