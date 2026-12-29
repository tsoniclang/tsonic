import type { ConstantId } from "@core/storage/constant";
import type { TypeId } from "@types/rows/type-rows";
import { rowAt, rowCount } from "@platform/list";
import { BindingRef } from "@core/bodies/structure";
import { SharedField } from "@core/bodies/expressions";
import { ArmPath, Deref, FieldPath, Location } from "@program/targets/control/events";
import type { Field } from "@core/storage/layout";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { fieldAt } from "../../layout/model/place.js";
import { ListShape, replaceable, SliceShape } from "../../layout/model/shape.js";
import { concat, decimal } from "../../platform/format.js";
import { IdList } from "@base/identity/list";
import { FieldValue, Element } from "../../tree/expression.js";
import { operatorAdd } from "../../tree/operator.js";
import type { Tree } from "../../tree/tree.js";
import { constantValue } from "./constant.js";
import { object, nothing, binary, type ExpressionId, integer, member, text } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

export class Address implements ImplicitlyCopyable {
    readonly base: ExpressionId;
    readonly key: ExpressionId | null;
    readonly known: string | null;
    readonly companion: ExpressionId | null;

    constructor(base: ExpressionId, key: ExpressionId | null, known: string | null, companion: ExpressionId | null) {
        this.base = base;
        this.key = key;
        this.known = known;
        this.companion = companion;
    }
}

export class Stored implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly key: ExpressionId | null;

    readonly field: Address | null;

    constructor(value: ExpressionId, location: ExpressionId | Address | null) {
        this.value = value;
        if (is<Address>(location)) {
            this.field = location;
            this.key = null;
        } else {
            this.field = null;
            this.key = location;
        }
    }
}

export function held(frame: mut<Frame>, value: Stored): Stored {
    const base = frame.keep(value.value, null);
    const key = value.key;
    return new Stored(base, key === null ? null : frame.keep(key, "key"));
}

export function content(tree: mut<Tree>, address: Address): ExpressionId {
    const key = address.key;
    if (key !== null) {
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
    const base = frame.keep(object, null);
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

export function emptyObject(frame: mut<Frame>, source: Source, type: TypeId): ExpressionId {
    let fields = new IdList<FieldValue>();
    if (written(source, type, "__proto__")) {
        const empty = nothing(frame.link.tree);
        fields.append(frame.link.tree.fields.add(new FieldValue("__proto__", empty)));
    }
    return object(frame.link.tree, fields);
}
