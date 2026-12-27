import { IdList } from "@base/identity/list";
import { ArrayBuild, ArrayFill, Begin, type Build, Complete, InterfaceBuild, Join, Widen } from "@core/operations/build";
import type { OperationId } from "@core/operations/operation";
import { FieldStep } from "@core/storage/place";
import { Write } from "@core/operations/transfer";
import type { SlotId } from "@core/storage/slot";
import type { TypeId } from "@types/rows/type-rows";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { ArrayShape, ListShape } from "../../layout/model/shape.js";
import { type Expression, FieldValue } from "../../tree/expression.js";
import { keywordEmpty } from "../../tree/literal.js";
import { arrayOf, zeroArray } from "../values/array.js";
import { type ExpressionId, object } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import { fieldKeyed, fieldRow, incoming, keyField, Stored } from "../values/place.js";
import { give } from "../slots/result.js";
import type { Source } from "../frame/source.js";
import { joined } from "../values/text.js";
import { widen, widensByArm } from "../values/union.js";
import { buildView } from "../values/view.js";

// Whether the operation uses a value that it takes more than once. Then all open expressions get names first.
export function reusesValue(source: Source, operation: Build): boolean {
    return is<Widen>(operation) && widensByArm(source.layout, operation);
}

function add(frame: mut<Frame>, fields: mut<IdList<FieldValue>>, name: string, value: ExpressionId): void {
    fields.append(frame.link.tree.fields.add(new FieldValue(name, value)));
}

// An object with all its fields. `filled` tells whether the current operation took their values, or they are still empty.
function fieldsOf(frame: mut<Frame>, source: Source, type: TypeId, filled: boolean): ExpressionId {
    const count = source.layout.shapes.object(type).fields.count;
    let fields = new IdList<FieldValue>();
    for (let position: uint32 = 0; position < count; position += 1) {
        const value = filled ? frame.next() : frame.link.tree.expressions.add(keywordEmpty);
        add(frame, fields, fieldRow(source, type, position).name, value);
        if (!fieldKeyed(source, type, position)) continue;
        const key = filled ? frame.next() : frame.link.tree.expressions.add(keywordEmpty);
        add(frame, fields, keyField(source, type, position), key);
    }
    return object(frame.link.tree, fields);
}

function begin(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, operation: Begin): void {
    if (homes.literal(id)) return;
    const value = fieldsOf(frame, source, operation.type, false);
    give(frame, source, homes, operation.result, new Stored(value, null));
}

// A record has no address fields. Save effects in source order, then place the stable values in layout order.
function arrange(frame: mut<Frame>, source: Source, homes: Homes, end: OperationId, count: uint32): void {
    frame.flush();
    frame.take(count);
    let values = new IdList<Expression>();
    let part = end;
    for (let i: uint32 = 0; i < count; i += 1) values.append(frame.next());
    let ordered = new IdList<Expression>();
    for (let i: uint32 = 0; i < count; i += 1) ordered.append(values.at(i));
    for (let i: uint32 = 0; i < count; i += 1) {
        part = homes.priorWrite(part);
        const write = source.code.body.rows.operations.at(part).operation;
        if (!is<Write>(write)) throw new Error("Expected a record write");
        const place = source.place(write.place);
        const field = source.code.body.rows.steps.at(source.code.body.rows.pool.at(place.steps, 0));
        if (!is<FieldStep>(field)) throw new Error("Expected a record field");
        ordered.replace(field.position, values.at(count - 1 - i));
    }
    for (let i: uint32 = 0; i < count; i += 1) frame.push(ordered.at(i));
}

// The end of a literal. The writes left the values of its fields among the open expressions.
export function finish(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, object: SlotId): void {
    const type = source.slot(object).type;
    const fields = source.layout.shapes.object(type).fields.count;
    let count = fields;
    for (let position: uint32 = 0; position < fields; position += 1) {
        if (fieldKeyed(source, type, position)) count += 1;
    }
    if (homes.reordered(id)) arrange(frame, source, homes, id, count);
    frame.take(count);
    const value = fieldsOf(frame, source, type, true);
    give(frame, source, homes, object, new Stored(value, null));
}

function elements(frame: mut<Frame>, source: Source, operation: ArrayBuild): ExpressionId {
    const shape = source.layout.shapes.at(operation.type);
    if (!is<ArrayShape | ListShape>(shape)) throw new Error("Expected an array or a list");
    let items = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.elements.count; position += 1) {
        const value = source.code.body.rows.taken.at(source.code.body.rows.pool.at(operation.elements, position));
        items.append(incoming(frame, source, value, null).value);
    }
    return arrayOf(frame.link, shape, items);
}

export function build(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, operation: Build): void {
    if (is<Begin>(operation)) {
        begin(frame, source, homes, id, operation);
    } else if (is<Complete>(operation)) {
        if (homes.literal(id)) finish(frame, source, homes, id, operation.object);
    } else if (is<ArrayBuild>(operation)) {
        const value = elements(frame, source, operation);
        give(frame, source, homes, operation.result, new Stored(value, null));
    } else if (is<ArrayFill>(operation)) {
        const shape = source.layout.shapes.at(operation.type);
        if (!is<ArrayShape>(shape)) throw new Error("Expected an array");
        const value = zeroArray(frame.link.tree, source.layout.shapes, shape);
        give(frame, source, homes, operation.result, new Stored(value, null));
    } else if (is<InterfaceBuild>(operation)) {
        const value = buildView(frame, source, operation);
        give(frame, source, homes, operation.result, new Stored(value, null));
    } else if (is<Widen>(operation)) {
        const from = incoming(frame, source, operation.value, null).value;
        const value = widen(frame.link.tree, source.program, source.layout, operation, from);
        give(frame, source, homes, operation.result, new Stored(value, null));
    } else if (is<Join>(operation)) {
        const value = joined(frame, source, operation);
        give(frame, source, homes, operation.result, new Stored(value, null));
    } else throw new Error("A closure has a body of its own");
}
