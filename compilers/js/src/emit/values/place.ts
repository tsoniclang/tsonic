import type { ConstantId } from "@core/storage/constant";
import type { TypeId } from "@types/rows/type-rows";
import { rowAt, rowCount } from "@platform/list";
import { BindingRef } from "@core/bodies/structure";
import { SharedField } from "@core/bodies/expressions";
import { ArmPath, Deref, FieldPath, Location } from "@program/targets/control/events";
import type { Field } from "@core/storage/layout";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { fieldAt } from "../../layout/model/place.js";
import { ListShape, SliceShape, replaceable } from "../../layout/model/shape.js";
import { concat, decimal } from "../../platform/format.js";
import { IdList } from "@base/identity/list";
import { Element, FieldValue } from "../../tree/expression.js";
import { operatorAdd } from "../../tree/operator.js";
import { TextLiteral } from "../../tree/literal.js";
import type { Tree } from "../../tree/tree.js";
import { constantValue } from "./constant.js";
import { type ExpressionId, binary, integer, member, nothing, object, text } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Address, Stored } from "../frame/address.js";

export function held(frame: mut<Frame>, value: Stored): Stored {
    const base = frame.keep(value.value, "base");
    const key = value.key;
    return new Stored(base, key === null ? null : frame.keep(key, "key"));
}

export function content(tree: mut<Tree>, address: Address): ExpressionId {
    const key = address.key;
    if (key !== null) {
        const name = tree.expressions.at(key);
        if (is<TextLiteral>(name)) {
            return member(tree, address.base, name.value);
        }
        return tree.addExpression(new Element(address.base, key));
    }
    const known = address.known;
    if (known === null) {
        return address.base;
    }
    if (known !== "0") {
        return member(tree, address.base, known);
    }
    const zero = integer(tree, 0);
    return tree.addExpression(new Element(address.base, zero));
}

// The key as a value that can be passed.
export function passedKey(tree: mut<Tree>, address: Address): ExpressionId {
    const key = address.key;
    if (key !== null) {
        return key;
    }
    const known = address.known;
    if (known === null) {
        throw new Error("The address has no key");
    }
    return known === "0" ? integer(tree, 0) : text(tree, known);
}

export function fieldRow(source: Source, type: TypeId, position: uint32): Field {
    return fieldAt(source.program, type, position);
}

// Whether a field has a second one for the key of its loan.
export function fieldAddress(
    frame: mut<Frame>,
    source: Source,
    type: TypeId,
    position: uint32,
    object: ExpressionId,
): Address {
    const field = fieldRow(source, type, position);
    if (!fieldKeyed(source, type, position)) {
        return new Address(object, null, field.name, null);
    }
    const base = frame.keep(object, "object");
    const key = member(frame.link.tree, base, keyField(source, type, position));
    return new Address(base, null, field.name, key);
}

export function fieldKeyed(source: Source, type: TypeId, position: uint32): boolean {
    const field = fieldRow(source, type, position);
    return replaceable(source.program.types, field.type, field.content.local());
}

// The name of the second field of a loan with an address.
export function keyField(source: Source, type: TypeId, position: uint32): string {
    const wanted = concat(fieldRow(source, type, position).name, "_key");
    let name = wanted;
    for (let number: uint32 = 1; written(source, type, name); number += 1) {
        name = concat(wanted, decimal(number));
    }
    return name;
}

function written(source: Source, type: TypeId, name: string): boolean {
    const shape = source.layout.shapes.object(type);
    for (let position: uint32 = 0; position < shape.fields.count; position += 1) {
        if (fieldRow(source, type, position).name === name) {
            return true;
        }
    }
    return false;
}

// A path contains only fixed fields and previously evaluated coordinates.
export function placeAddress(frame: mut<Frame>, source: Source, place: Location): Address {
    const root = place.root;
    let type = is<BindingRef>(root) ? source.body.binding(root).type : source.program.constant(root).type;
    let address = is<BindingRef>(root)
        ? new Address(frame.homes.base(root), frame.homes.key(root), null, null)
        : new Address(frame.link.constant(source.program, root), null, null, null);
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const part = rowAt(place.path, i);
        const object = content(frame.link.tree, address);
        if (is<FieldPath>(part)) {
            address = fieldAddress(frame, source, type, part.index, object);
            type = part.type;
        } else if (is<Deref>(part)) {
            type = part.type;
            const companion = address.companion;
            if (companion !== null) {
                address = new Address(object, companion, null, null);
            }
        } else if (is<SharedField>(part)) {
            const base = source.layout.shapes.tagged(type) ? member(frame.link.tree, object, "value") : object;
            address = new Address(base, null, part.name, null);
            type = part.type;
        } else if (is<ArmPath>(part)) {
            if (source.layout.shapes.encloses(type, part.type)) {
                address = new Address(object, null, "value", null);
            }
            type = part.type;
        } else {
            const key = part.index;
            let index = is<BindingRef>(key)
                ? frame.homes.value(key)
                : constantValue(frame.link, source.program, source.layout, key);
            const shape = source.layout.shapes.at(type);
            let base = object;
            if (is<SliceShape>(shape) || (is<ListShape>(shape) && shape.packed)) {
                base = member(frame.link.tree, object, "data");
            }
            if (is<SliceShape>(shape)) {
                const start = member(frame.link.tree, object, "start");
                index = binary(frame.link.tree, operatorAdd, start, index);
            }
            address = new Address(base, index, null, null);
            type = part.type;
        }
    }
    return address;
}

export function coordinate(frame: mut<Frame>, source: Source, input: Location | ConstantId): ExpressionId {
    if (is<Location>(input)) {
        const address = placeAddress(frame, source, input);
        return content(frame.link.tree, address);
    }
    return constantValue(frame.link, source.program, source.layout, input);
}

// The reservation names every field in the order of the layout, so the object
// has one shape whichever field arrives first.
export function emptyObject(frame: mut<Frame>, source: Source, type: TypeId): ExpressionId {
    let fields = new ObjectFields(type);
    const count = source.layout.shapes.object(type).fields.count;
    for (let position: uint32 = 0; position < count; position += 1) {
        const empty = nothing(frame.link.tree);
        fields.append(frame, source, position, new Stored(empty, fieldKeyed(source, type, position) ? empty : null));
    }
    return fields.build(frame);
}

// The fields of one object literal, each with the key of its loan where it has one.
export class ObjectFields {
    private readonly type: TypeId;
    private rows: IdList<FieldValue>;

    constructor(type: TypeId) {
        this.type = type;
        this.rows = new IdList<FieldValue>();
    }

    append(this: mut<ObjectFields>, frame: mut<Frame>, source: Source, position: uint32, value: Stored): void {
        this.rows.append(
            frame.link.tree.fields.add(new FieldValue(fieldRow(source, this.type, position).name, value.value)),
        );
        const key = value.key;
        if (key !== null) {
            this.rows.append(frame.link.tree.fields.add(new FieldValue(keyField(source, this.type, position), key)));
        }
    }

    build(frame: mut<Frame>): ExpressionId {
        return object(frame.link.tree, this.rows);
    }
}
