import { IdList } from "@base/identity/list";
import { move, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt, fieldRun } from "../../layout/class.js";
import { plainType } from "../../layout/shape.js";
import { type Binding, temporary } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { Destructure, Inferred } from "../../tree/statement.js";
import { projectField } from "../expressions/places.js";
import { type ExpressionId, method0, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { emptiedRecord, movedOut } from "./moved.js";

// The name of the method that gives up every field at once. Device code has none.
function consuming(frame: Frame, type: TypeId): string | null {
    return frame.link.inDevice() ? null : frame.link.names.methods.transfer(type);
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
        const call = method0(frame.link.tree, owner, name);
        if (count === 1) {
            frame.statement(new Inferred(bindings.at(0), call, false));
        } else {
            const names = frame.link.tree.bindings.run(bindings);
            frame.statement(new Destructure(names, call));
        }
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
