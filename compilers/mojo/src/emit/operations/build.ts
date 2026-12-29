import type { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { IdList } from "@base/identity/list";
import {
    ArrayBuild,
    ArrayFill,
    Begin,
    type Build,
    Complete,
    InterfaceBuild,
    Join,
    Widen,
} from "@core/operations/build";
import { Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import { Copy, type Write } from "@core/operations/transfer";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { fieldAt, fieldRun, fieldName } from "../../layout/class.js";
import type { Expression } from "../../tree/expression.js";
import { kindString } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeAppendlist } from "../../runtime/catalog.js";
import { operatorAdd, operatorEqual } from "../../tree/operator.js";
import { beginSuffix } from "./list.js";
import { armOut } from "../values/arm.js";
import { arm, placeSpot } from "../values/place.js";
import { Assign, Evaluate, If } from "../../tree/statement.js";
import { packedInput } from "../values/packed.js";
import { newObject, runtimeCall2, whichConstructor } from "../adapters/apply.js";
import { elements, filled } from "../values/array.js";
import { binary, type ExpressionId, integer, named, text } from "../frame/expression.js";
import { type Frame, heldValue, Open, Result } from "../frame/frame.js";
import type { Literals } from "../slots/literal.js";
import { movedOut, onward, still } from "../slots/moved.js";
import { give, inputType, seen, stored, taken } from "../slots/operand.js";
import type { Source } from "../frame/source.js";
import { join } from "../values/text.js";
import { contentType } from "../types/typing.js";
import { widen } from "../values/union.js";
import type { Variables } from "../slots/variable.js";
import { view } from "../values/view.js";

// A source initializer writes self. All other non-contiguous constructions have one home per field.
function begin(frame: mut<Frame>, source: Source, operation: Begin): void {
    const object = source.object;
    if (object !== null && object.same(operation.result)) {
        return;
    }
    frame.beginFields(operation.result);
    const count = fieldRun(source.program, operation.type).count;
    for (let i: uint32 = 0; i < count; i += 1) {
        const field = fieldAt(source.program, operation.type, i);
        const type = contentType(frame.link, field.type, field.content);
        frame.reserveField(type);
    }
}

// The value of one field of an object that is written with all fields at once. It is an open expression until the object is.
export function fieldValue(frame: mut<Frame>, source: Source, operation: Write, literals: Literals): void {
    const place = source.place(operation.place);
    const root = place.root;
    if (!is<Id<Slot>>(root)) {
        throw new Error("An object literal needs a local owner");
    }
    const field = literals.field(source, source.slot(root).type, frame.current, 0);
    const value = stored(frame, source, operation.value, field.type, field.content);
    const type = contentType(frame.link, field.type, field.content);
    const moves = field.content.owned() && !still(frame.link.program, field.type);
    frame.push(new Open(value, type, heldValue, false, moves));
}

// Point(x=a, y=b), in the order in which the program writes the fields
export function complete(
    frame: mut<Frame>,
    source: Source,
    variables: Variables,
    literals: Literals | null,
    operation: Complete,
): void {
    if (source.object !== null && source.object.same(operation.object)) {
        return;
    }
    const object = source.slot(operation.object).type;
    const count = fieldRun(source.program, object).count;
    let inputs = new IdList<Expression>();
    const whole = frame.link.names.constructors.whole(object);
    if (whole !== null) {
        inputs.append(whichConstructor(frame.link, whole));
    }
    for (let position: uint32 = 0; position < count; position += 1) {
        const index = literals === null ? position : literals.logical(frame.current, position);
        const field = fieldAt(source.program, object, index);
        let value: ExpressionId;
        if (literals === null) {
            const home = frame.component(operation.object, index);
            if (home === null) {
                throw new Error("Missing field home at Complete");
            }
            value = field.content.owned() ? movedOut(frame.link, field.type, home) : home;
        } else {
            const open = frame.next();
            value = field.content.owned() ? onward(frame.link, field.type, open) : open;
        }
        const argument = whole === null ? packedInput(frame.link, object, index, value) : value;
        inputs.append(named(frame.link.tree, fieldName(source.program, object, field.name), argument));
    }
    if (literals === null) {
        frame.finishFields(operation.object);
    }
    const value = newObject(frame.link, object, move(inputs));
    // The shared compiler counts the `Complete` as a use, so it is the only one of an object that could be nested.
    if (source.nested(operation.object)) {
        return frame.statement(new Evaluate(value, false));
    }
    give(frame, source, variables, operation.object, new Result(value, false));
}

export function build(frame: mut<Frame>, source: Source, variables: Variables, operation: Build): void {
    if (is<Begin>(operation)) {
        return begin(frame, source, operation);
    }
    if (is<Complete>(operation)) {
        return complete(frame, source, variables, null, operation);
    }
    if (is<Widen>(operation)) {
        return widen(frame, source, variables, operation);
    }
    if (is<InterfaceBuild>(operation)) {
        return view(frame, source, variables, operation);
    }
    if (is<Join>(operation)) {
        const text = join(frame, source, operation);
        return give(frame, source, variables, operation.result, new Result(text, false));
    }
    if (is<ArrayBuild>(operation)) {
        const list = elements(frame, source, operation);
        return give(frame, source, variables, operation.result, new Result(list, false));
    }
    if (!is<ArrayFill>(operation)) {
        throw new Error("A body of an instance has a value of a template");
    }
    const array = filled(frame, operation);
    give(frame, source, variables, operation.result, new Result(array, false));
}

export function prepare(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId): void {
    const op = source.code.body.row(id).operation;
    if (is<Call>(op)) {
        return beginSuffix(frame, source, op);
    }
    if (!is<Copy>(op)) {
        throw new Error("Expected the first part of a prefix");
    }
    const empty = text(frame.link.tree, "");
    give(frame, source, variables, op.result, new Result(empty, true));
}

function payload(source: Source, step: OperationId): TypeId {
    const read = source.code.body.row(step).operation;
    if (is<Copy>(read)) {
        return source.slot(read.result).type;
    }
    if (is<Call>(read)) {
        return inputType(source, read, 0);
    }
    throw new Error("Expected a prefix supply");
}

function extend(frame: mut<Frame>, source: Source, write: Write, type: TypeId): void {
    const spot = placeSpot(frame, source, write.place);
    const string = source.program.types.kind(type).same(kindString);
    const given = string && spot.type.same(type) ? seen(frame, source, write.value) : taken(frame, source, write.value);
    const target = spot.type.same(type) ? spot.value : arm(frame.link, spot, type).value;
    const suffix = spot.type.same(type) ? given : armOut(frame.link, spot.type, type, given);
    if (string) {
        const value = binary(frame.link.tree, operatorAdd, target, suffix);
        return frame.statement(new Assign(target, value));
    }
    const append = runtimeCall2(frame.link, runtimeAppendlist, target, suffix);
    frame.statement(new Evaluate(append, true));
}

// The ordinary store already emitted since first is the non-giving arm.
// No part of the operand expression is replayed here.
export function grow(
    frame: mut<Frame>,
    source: Source,
    write: Write,
    marker: ExpressionId | null,
    first: uint32,
): void {
    const prefix = source.code.prefix(frame.current);
    for (let i: uint32 = 0; i < prefix.count; i += 1) {
        const row = source.code.prefixRow(source.code.at(prefix, i));
        if (!row.canGive) {
            continue;
        }
        const type = payload(source, row.step);
        if (marker === null) {
            return extend(frame, source, write, type);
        }
        const no = frame.cut(first);
        frame.enter();
        extend(frame, source, write, type);
        const yes = frame.leave();
        const number = integer(frame.link.tree, row.step.position + 1);
        const test = binary(frame.link.tree, operatorEqual, marker, number);
        const some = frame.link.tree.block(yes);
        const other = frame.link.tree.block(no);
        frame.statement(new If(test, some, other));
    }
}
