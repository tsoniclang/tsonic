import { IdList } from "@base/identity/list";
import { ArrayBuild, ArrayFill, Begin, type Build, Complete, InterfaceBuild, Join, Widen } from "@core/operations/build";
import type { Call } from "@core/operations/call";
import type { Write } from "@core/operations/transfer";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { emptyField, fieldRun } from "../../layout/class.js";
import type { Expression } from "../../tree/expression.js";
import { Assign, Evaluate } from "../../tree/statement.js";
import { newObject } from "../adapters/apply.js";
import { elements, filled } from "../values/array.js";
import { integer, member, named } from "../frame/expression.js";
import { type Frame, heldValue, Open, Result } from "../frame/frame.js";
import type { Literals } from "../slots/literal.js";
import { onward, still } from "../slots/moved.js";
import { give, stored } from "../slots/operand.js";
import type { Source } from "../frame/source.js";
import { append, join } from "../values/text.js";
import { placeValue } from "../values/place.js";
import { extendList } from "./list.js";
import { contentType } from "../types/typing.js";
import { widen } from "../values/union.js";
import type { Variables } from "../slots/variable.js";
import { view } from "../values/view.js";

// In a constructor the fields are written one by one, and nothing begins. Only a class without fields has one byte to write.
function begin(frame: mut<Frame>, source: Source, operation: Begin): void {
    const object = source.object;
    if (object === null || !object.same(operation.result)) {
        throw new Error("Expected an object that is written as one call");
    }
    if (fieldRun(source.program, operation.type).count !== 0) return;
    const self = frame.variable(object);
    const place = member(frame.link.tree, self, emptyField);
    const nothing = integer(frame.link.tree, 0);
    frame.statement(new Assign(place, nothing));
}

// The value of one field of an object that is written with all fields at once. It is an open expression until the object is.
export function fieldValue(frame: mut<Frame>, source: Source, operation: Write, literals: Literals): void {
    const field = literals.field(source, frame.current, 0);
    const value = stored(frame, source, operation.value, field.type, field.content);
    const type = contentType(frame.link, field.type, field.content);
    const moves = field.content.owned() && !still(frame.link.program, field.type);
    frame.push(new Open(value, type, heldValue, false, moves));
}

// Point(x=a, y=b), in the order in which the program writes the fields
export function complete(frame: mut<Frame>, source: Source, variables: Variables, literals: Literals, operation: Complete): void {
    const object = source.slot(operation.object).type;
    const count = fieldRun(source.program, object).count;
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < count; position += 1) {
        const field = literals.field(source, frame.current, position);
        let value = frame.next();
        if (field.content.owned()) value = onward(frame.link, field.type, value);
        inputs.append(named(frame.link.tree, field.name, value));
    }
    const value = newObject(frame.link, object, move(inputs));
    // The shared compiler counts the `Complete` as a use, so it is the only one of an object that could be nested.
    if (source.nested(operation.object)) return frame.statement(new Evaluate(value, false));
    give(frame, source, variables, operation.object, new Result(value, false));
}

export function build(frame: mut<Frame>, source: Source, variables: Variables, operation: Build): void {
    if (is<Begin>(operation)) return begin(frame, source, operation);
    if (is<Widen>(operation)) return widen(frame, source, variables, operation);
    if (is<InterfaceBuild>(operation)) return view(frame, source, variables, operation);
    if (is<Join>(operation)) {
        const text = join(frame, source, operation);
        return give(frame, source, variables, operation.result, new Result(text, false));
    }
    if (is<ArrayBuild>(operation)) {
        const list = elements(frame, source, operation);
        return give(frame, source, variables, operation.result, new Result(list, false));
    }
    if (!is<ArrayFill>(operation)) throw new Error("A body of an instance has a value of a template");
    const array = filled(frame, operation);
    give(frame, source, variables, operation.result, new Result(array, false));
}

// An extension consumes only the suffix. The destination was selected before it.
export function extend(frame: mut<Frame>, source: Source, write: Write, operation: Join | Call): void {
    if (is<Join>(operation)) return append(frame, source, write.place, operation);
    const list = placeValue(frame, source, write.place);
    const value = extendList(frame, source, operation, list);
    frame.statement(new Evaluate(value, true));
}
