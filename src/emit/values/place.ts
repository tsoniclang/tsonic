import { Id } from "@base/identity/id";
import type { TypeId } from "@types/rows/type-rows";
import type { Constant } from "@core/storage/constant";
import { ArmStep, ElementStep, EntryStep, FieldStep, type Operand, type Place, type PlaceId, SharedStep, type Step, type Taken, TargetStep } from "@core/storage/place";
import type { Slot, SlotId } from "@core/storage/slot";
import type { Field } from "@core/storage/layout";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import type { Loans } from "../../layout/loans/addresses.js";
import { fieldAt, slotRoot, stepAt, storageDepth, typeAfter } from "../../layout/model/place.js";
import { ListShape, MapShape, replaceable, SliceShape } from "../../layout/model/shape.js";
import { concat, decimal } from "../../platform/format.js";
import { Element, Reference } from "../../tree/expression.js";
import { operatorAdd } from "../../tree/operator.js";
import type { Tree } from "../../tree/tree.js";
import { constantValue } from "./constant.js";
import { binary, type ExpressionId, integer, member, text } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { untagged } from "./union.js";

// `base[key]` is the storage. The key is null if the loan graph knows it, because then it is not passed.
export class Address implements ImplicitlyCopyable {
    readonly base: ExpressionId;
    readonly key: ExpressionId | null;
    readonly known: string | null;

    constructor(base: ExpressionId, key: ExpressionId | null, known: string | null) {
        this.base = base;
        this.key = key;
        this.known = known;
    }
}

// A place after some of its steps, and the object that the last step was read from.
class Reached implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly holder: ExpressionId;

    constructor(value: ExpressionId, holder: ExpressionId) {
        this.value = value;
        this.holder = holder;
    }
}

// The storage of an address. The key 0 belongs to a slot that is kept in an array.
export function content(tree: mut<Tree>, address: Address): ExpressionId {
    const key = address.key;
    if (key !== null) return tree.expressions.add(new Element(address.base, key));
    const known = address.known;
    if (known === null) throw new Error("The address has no key");
    if (known !== "0") return member(tree, address.base, known);
    const zero = integer(tree, 0);
    return tree.expressions.add(new Element(address.base, zero));
}

// The key as a value that can be passed.
export function passedKey(tree: mut<Tree>, address: Address): ExpressionId {
    const key = address.key;
    if (key !== null) return key;
    const known = address.known;
    if (known === null) throw new Error("The address has no key");
    return known === "0" ? integer(tree, 0) : text(tree, known);
}

export function fieldRow(source: Source, type: TypeId, position: uint32): Field {
    return source.program.field(fieldAt(source.program, source.layout.shapes, type, position));
}

function fieldNode(source: Source, type: TypeId, position: uint32): uint32 {
    return source.layout.loans.field(fieldAt(source.program, source.layout.shapes, type, position));
}

// Whether a field has a second one for the key of its loan.
export function fieldKeyed(source: Source, type: TypeId, position: uint32): boolean {
    const node = fieldNode(source, type, position);
    const field = fieldRow(source, type, position);
    return replaceable(source.program.types, field.type, field.content.mutable()) && source.layout.loans.addressed(node) && source.layout.loans.key(node) === null;
}

// The name of the second field of a loan with an address.
export function keyField(source: Source, type: TypeId, position: uint32): string {
    const wanted = concat(fieldRow(source, type, position).name, "_key");
    let name = wanted;
    for (let number: uint32 = 1; written(source, type, name); number += 1) name = concat(wanted, decimal(number));
    return name;
}

function written(source: Source, type: TypeId, name: string): boolean {
    const shape = source.layout.shapes.object(type);
    for (let position: uint32 = 0; position < shape.fields.count; position += 1) {
        if (fieldRow(source, type, position).name === name) return true;
    }
    return false;
}

// The variable of a slot, or the expression of a nested temporary.
export function slotValue(frame: mut<Frame>, source: Source, slot: SlotId): ExpressionId {
    return source.nested(slot) ? frame.next() : frame.storage.home(slot);
}

// The base and the key that a slot holds.
export function slotAddress(frame: mut<Frame>, source: Source, slot: SlotId): Address {
    const base = slotValue(frame, source, slot);
    const known = source.layout.loans.key(source.node(slot));
    if (known !== null) return new Address(base, null, known);
    return new Address(base, source.nested(slot) ? frame.next() : frame.storage.key(slot), null);
}

export function taken(frame: mut<Frame>, source: Source, value: Taken): ExpressionId {
    return is<Id<Slot>>(value) ? slotValue(frame, source, value) : constantValue(frame.link, source.program, source.layout, value);
}

// What an operation works on: a function, an interface value, or the receiver of an operation. It can be behind a loan with an
// address.
export function behind(frame: mut<Frame>, source: Source, value: Taken): ExpressionId {
    if (!is<Id<Slot>>(value) || !source.addressed(value)) return taken(frame, source, value);
    const address = slotAddress(frame, source, value);
    return content(frame.link.tree, address);
}

export function operand(frame: mut<Frame>, source: Source, value: Operand): ExpressionId {
    return is<Id<Constant>>(value) ? constantValue(frame.link, source.program, source.layout, value) : placeValue(frame, source, value);
}

function typeBefore(source: Source, place: Place, position: uint32): TypeId {
    return typeAfter(source.code.body, place, position, source.rootType(place));
}

function rootReached(frame: mut<Frame>, source: Source, place: Place): Reached {
    const root = place.root;
    if (!is<Id<Slot>>(root)) {
        const constant = frame.link.constant(source.program, root);
        return new Reached(constant, constant);
    }
    // The key of the slot is read by the step that follows the loan.
    const value = slotValue(frame, source, root);
    return new Reached(value, value);
}

function walk(frame: mut<Frame>, source: Source, place: Place, count: uint32): Reached {
    let reached = rootReached(frame, source, place);
    for (let position: uint32 = 0; position < count; position += 1) {
        const step = stepAt(source.code.body, place, position);
        const value = is<TargetStep>(step) ? referent(frame, source, place, position, reached) : follow(frame, source, step, typeBefore(source, place, position), reached.value);
        reached = new Reached(value, reached.value);
    }
    return reached;
}

// The array with the elements. A slice and a list of bytes have it in a field.
function elements(frame: mut<Frame>, source: Source, type: TypeId, object: ExpressionId): ExpressionId {
    const shape = source.layout.shapes.at(type);
    return is<SliceShape>(shape) || (is<ListShape>(shape) && shape.packed) ? member(frame.link.tree, object, "data") : object;
}

// The object that holds the value of an entry. A loop has it in its cursor.
function entryOf(frame: mut<Frame>, source: Source, step: EntryStep): ExpressionId {
    const entry = slotValue(frame, source, step.entry);
    return source.cursor(step.entry) ? member(frame.link.tree, entry, "value") : entry;
}

// The key or the value of an entry. A set has only keys, and they are its entries.
function partOf(frame: mut<Frame>, source: Source, step: EntryStep, type: TypeId): ExpressionId {
    const entry = entryOf(frame, source, step);
    const shape = source.layout.shapes.at(type);
    if (!is<MapShape>(shape)) throw new Error("Expected a map or a set");
    return shape.value === null ? entry : member(frame.link.tree, entry, step.key ? "key" : "value");
}

// The index in that array.
function indexOf(frame: mut<Frame>, source: Source, step: ElementStep, type: TypeId, object: ExpressionId): ExpressionId {
    const index = taken(frame, source, step.index);
    if (!is<SliceShape>(source.layout.shapes.at(type))) return index;
    const start = member(frame.link.tree, object, "start");
    return binary(frame.link.tree, operatorAdd, start, index);
}

// The object of the active member. With tags it is in a field, because a member with a field is never absence.
function memberObject(frame: mut<Frame>, source: Source, union: TypeId, object: ExpressionId): ExpressionId {
    return source.layout.shapes.tagged(union) ? member(frame.link.tree, object, "value") : object;
}

function follow(frame: mut<Frame>, source: Source, step: Step, type: TypeId, object: ExpressionId): ExpressionId {
    if (is<FieldStep>(step)) return member(frame.link.tree, object, fieldRow(source, type, step.position).name);
    if (is<ElementStep>(step)) {
        const base = elements(frame, source, type, object);
        const index = indexOf(frame, source, step, type, object);
        return frame.link.tree.expressions.add(new Element(base, index));
    }
    if (is<SharedStep>(step)) {
        const active = memberObject(frame, source, type, object);
        return member(frame.link.tree, active, step.name);
    }
    if (is<EntryStep>(step)) return partOf(frame, source, step, type);
    if (is<ArmStep>(step)) return armValue(frame, source, type, step.type, object);
    return member(frame.link.tree, object, "value");
}

// Only a type parameter can be an arm that has absence itself. Then the object is used twice.
function armValue(frame: mut<Frame>, source: Source, union: TypeId, arm: TypeId, object: ExpressionId): ExpressionId {
    if (!source.layout.shapes.encloses(union, arm)) return object;
    if (!source.layout.shapes.nullable(arm)) return member(frame.link.tree, object, "value");
    const known = is<Reference>(frame.link.tree.expressions.at(object)) ? object : frame.keep(object, null);
    return untagged(frame.link.tree, known, true);
}

// What the loan at this position refers to.
function referent(frame: mut<Frame>, source: Source, place: Place, position: uint32, reached: Reached): ExpressionId {
    const address = heldAddress(frame, source, place, position, reached);
    return address === null ? reached.value : content(frame.link.tree, address);
}

// The address that a slot or a field holds, or null if the loan is the object itself.
function heldAddress(frame: mut<Frame>, source: Source, place: Place, position: uint32, reached: Reached): Address | null {
    const root = place.root;
    if (position === 0) {
        if (!is<Id<Slot>>(root) || !source.addressed(root)) return null;
        const known = source.layout.loans.key(source.node(root));
        if (known !== null) return new Address(reached.value, null, known);
        return new Address(reached.value, source.nested(root) ? frame.next() : frame.storage.key(root), null);
    }
    const step = stepAt(source.code.body, place, position - 1);
    if (!is<FieldStep>(step)) throw new Error("Only a slot or a field holds a loan");
    const type = typeBefore(source, place, position - 1);
    const node = fieldNode(source, type, step.position);
    const field = fieldRow(source, type, step.position);
    if (!replaceable(source.program.types, field.type, field.content.mutable()) || !source.layout.loans.addressed(node)) return null;
    const known = source.layout.loans.key(node);
    if (known !== null) return new Address(reached.value, null, known);
    return new Address(reached.value, member(frame.link.tree, reached.holder, keyField(source, type, step.position)), null);
}

// What a storage holds. A loan with a key that is passed has two parts.
export class Stored implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly key: ExpressionId | null;

    constructor(value: ExpressionId, key: ExpressionId | null) {
        this.value = value;
        this.key = key;
    }
}

// A loan with an address as the storage of this node takes it: the object itself, the base, or base and key.
export function handed(tree: mut<Tree>, loans: Loans, address: Address, node: uint32): Stored {
    if (!loans.addressed(node)) return new Stored(content(tree, address), null);
    return new Stored(address.base, loans.key(node) === null ? passedKey(tree, address) : null);
}

// A value that an operation takes. `node` is the storage that gets it, or null if that cannot hold a loan for change.
export function incoming(frame: mut<Frame>, source: Source, value: Taken, node: uint32 | null): Stored {
    if (!is<Id<Slot>>(value) || !source.addressed(value)) return new Stored(taken(frame, source, value), null);
    if (node === null) throw new Error("The storage cannot hold a loan");
    const address = slotAddress(frame, source, value);
    return handed(frame.link.tree, source.layout.loans, address, node);
}

// The node of a storage that can hold a loan for change.
export function storageNode(source: Source, id: PlaceId): uint32 | null {
    const place = source.place(id);
    const count = place.steps.count;
    if (count === 0) return source.node(slotRoot(place));
    const step = stepAt(source.code.body, place, count - 1);
    return is<FieldStep>(step) ? fieldNode(source, typeBefore(source, place, count - 1), step.position) : null;
}

// What a place holds, as the slot of the result takes it.
export function held(frame: mut<Frame>, source: Source, id: PlaceId, result: SlotId): Stored {
    const place = source.place(id);
    const count = place.steps.count;
    const reached = walk(frame, source, place, count);
    const loan = source.slot(result).content.mutable() && storageNode(source, id) !== null;
    const address = loan ? heldAddress(frame, source, place, count, reached) : null;
    if (address === null) return new Stored(reached.value, null);
    return handed(frame.link.tree, source.layout.loans, address, source.node(result));
}

// The storage itself, also if it holds a loan. Both parts can be the target of an assignment.
export function stored(frame: mut<Frame>, source: Source, id: PlaceId): Stored {
    const place = source.place(id);
    const count = place.steps.count;
    const reached = walk(frame, source, place, count);
    if (count !== 0 && !is<FieldStep>(stepAt(source.code.body, place, count - 1))) return new Stored(reached.value, null);
    const address = heldAddress(frame, source, place, count, reached);
    return new Stored(reached.value, address === null ? null : address.key);
}

// Whether the place goes through a field that holds a loan with a key. Then the object of the field is needed twice.
export function keyedField(source: Source, id: PlaceId): boolean {
    const place = source.place(id);
    for (let position: uint32 = 0; position < place.steps.count; position += 1) {
        const step = stepAt(source.code.body, place, position);
        if (!is<FieldStep>(step)) continue;
        const type = typeBefore(source, place, position);
        if (fieldKeyed(source, type, step.position)) return true;
    }
    return false;
}

// What the place holds. The same expression is the target of an assignment.
export function placeValue(frame: mut<Frame>, source: Source, id: PlaceId): ExpressionId {
    const place = source.place(id);
    return walk(frame, source, place, place.steps.count).value;
}

// Where the place is. Two loans of it have the same address.
export function placeAddress(frame: mut<Frame>, source: Source, id: PlaceId): Address {
    const place = source.place(id);
    const depth = storageDepth(source.code.body, source.layout.shapes, place, source.rootType(place));
    if (depth === 0) return new Address(frame.storage.box(slotRoot(place)), null, "0");
    const reached = walk(frame, source, place, depth - 1);
    const step = stepAt(source.code.body, place, depth - 1);
    if (is<TargetStep>(step)) {
        const address = heldAddress(frame, source, place, depth - 1, reached);
        if (address === null) throw new Error("The loan has no address");
        return address;
    }
    if (is<ElementStep>(step)) {
        const type = typeBefore(source, place, depth - 1);
        const base = elements(frame, source, type, reached.value);
        return new Address(base, indexOf(frame, source, step, type, reached.value), null);
    }
    if (is<SharedStep>(step)) {
        const active = memberObject(frame, source, typeBefore(source, place, depth - 1), reached.value);
        return new Address(active, null, step.name);
    }
    if (is<EntryStep>(step)) return new Address(entryOf(frame, source, step), null, "value");
    if (!is<FieldStep>(step)) return new Address(reached.value, null, "value");
    return new Address(reached.value, null, fieldRow(source, typeBefore(source, place, depth - 1), step.position).name);
}
