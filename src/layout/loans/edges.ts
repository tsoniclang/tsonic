import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body } from "@core/bodies/body";
import type { DeliveryKey } from "@core/storage/key";
import type { TypeRow } from "@types/rows/type-rows";
import { ElementStep, FieldStep, SharedStep, TargetStep } from "@core/storage/place";
import { CaptureSlot, type Slot, type SlotId } from "@core/storage/slot";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import { type List, rowAt } from "@platform/list";
import type { BodyList } from "@program/rows/body-list";
import type { LoanFlow } from "@program/loans/flow";
import type { LentPlace } from "@program/loans/table";
import type { Program } from "@program/rows/program";
import { joinKeys, Keys, keyVaries } from "./key.js";
import { type PlaceLoans, temporary } from "./place.js";
import { fieldAt, slotRoot, stepAt, storageDepth, typeAfter } from "../model/place.js";
import { replaceable, type Shapes } from "../model/shape.js";

// What a node is in JavaScript.
export const loanPassed: uint32 = 0;
// A value, a loan for reading, which is the value, or a slice.
export const loanValue: uint32 = 1;
// A closure writes a captured variable itself, without an address.
export const loanCapture: uint32 = 2;
// A loan that only names a place. A write through it goes to the place.
export const loanName: uint32 = 3;
export const loanTemporary: uint32 = 4;

function slotRole(program: Program, rows: Body, names: PlaceLoans, id: SlotId): uint32 {
    const slot = rows.slot(id);
    if (!replaceable(program.types, slot.type, slot.content.mutable())) return loanValue;
    // A capture that gets another loan is a variable like any other.
    if (is<CaptureSlot>(slot.role) && !names.written(id)) return loanCapture;
    if (names.at(id) !== null) return loanName;
    return temporary(rows, id) ? loanTemporary : loanPassed;
}

function loanRoles(program: Program, bodies: BodyList, flow: LoanFlow, names: List<PlaceLoans>): Uint32Vector {
    let roles = zeros(flow.nodes.count());
    for (let body: uint32 = 0; body < bodies.count; body += 1) {
        const rows: borrow<Body> = bodies.code(program, body).body;
        for (let position: uint32 = 0; position < rows.slotCount(); position += 1) {
            const id = new Id<Slot>(position);
            const role = slotRole(program, rows, rowAt(names, body), id);
            roles.replace(flow.nodes.slot(body, id), role);
        }
    }
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (program.types.open(type)) continue;
        const fields = program.fieldsOf(type);
        if (fields !== null) for (let n: uint32 = 0; n < fields.count; n += 1) {
            const id = program.at(fields, n);
            const field = program.field(id);
            if (!replaceable(program.types, field.type, field.content.mutable())) roles.replace(flow.nodes.field(id), loanValue);
        }
        const released = flow.nodes.released(type);
        if (released !== null) roles.replace(released, loanValue);
    }
    return move(roles);
}

// What is lent: the same storage as before, a storage with this key, or a slot as a whole.
class Lent {
    readonly passes: boolean;
    readonly slot: boolean;
    readonly key: uint32;

    constructor(passes: boolean, slot: boolean, key: uint32) {
        this.passes = passes;
        this.slot = slot;
        this.key = key;
    }
}

function lentPlace(program: Program, shapes: Shapes, bodies: BodyList, keys: mut<Keys>, lent: LentPlace): Lent {
    const rows: borrow<Body> = bodies.code(program, lent.body).body;
    const place = rows.place(lent.place);
    const root = rows.slot(slotRoot(place)).type;
    const depth = storageDepth(rows, shapes, place, root);
    if (depth === 0) return new Lent(false, true, keys.constant("0"));
    const last = stepAt(rows, place, depth - 1);
    if (is<TargetStep>(last)) return new Lent(true, false, 0);
    if (is<ElementStep>(last)) return new Lent(false, false, keyVaries);
    if (!is<FieldStep>(last)) return new Lent(false, false, keys.constant(is<SharedStep>(last) ? last.name : "value"));
    const field = fieldAt(program, shapes, typeAfter(rows, place, depth - 1, root), last.position);
    return new Lent(false, false, keys.constant(program.field(field).name));
}

// The edges between loans that pass an address on in JavaScript, and what is known where a loan begins.
export class LoanEdges {
    readonly roles: Uint32Vector;
    // One for each edge that passes no address on.
    stops: Uint32Vector;
    // By node the key of the loans that begin there.
    begins: Uint32Vector;
    // The edges that lend a slot as a whole.
    slots: Uint32Vector;
    keys: Keys;

    constructor(program: Program, shapes: Shapes, bodies: BodyList, flow: LoanFlow, names: List<PlaceLoans>) {
        this.roles = loanRoles(program, bodies, flow, names);
        this.stops = zeros(flow.edgeCount());
        this.begins = zeros(flow.nodes.count());
        this.slots = new Uint32Vector(0xffff_ffff);
        this.keys = new Keys();
        for (let position: uint32 = 0; position < flow.edgeCount(); position += 1) {
            const edge = flow.edge(position);
            const place = edge.place;
            const lent = place === null || this.value(edge.to) ? null : lentPlace(program, shapes, bodies, this.keys, place);
            if (lent !== null && !lent.passes) this.begin(edge.to, lent.key);
            if (lent !== null && lent.slot) this.slots.append(position);
            const passes = edge.same || (lent !== null && lent.passes);
            if (!passes || this.value(edge.from) || this.value(edge.to)) this.stops.replace(position, 1);
        }
        this.views(program, flow);
    }

    private value(node: uint32): boolean { return this.roles.at(node) === loanValue; }

    begin(this: mut<LoanEdges>, node: uint32, key: uint32): void {
        const joined = joinKeys(this.begins.at(node), key);
        this.begins.replace(node, joined);
    }

    // A value that is not a loan for change is put into an array if the functions of the interface need an address.
    private views(this: mut<LoanEdges>, program: Program, flow: LoanFlow): void {
        for (let position: uint32 = 0; position < program.deliveries(); position += 1) {
            const view = flow.nodes.view(program.delivery(new Id<DeliveryKey>(position)).seen);
            if (view === null) throw new Error("Missing interface");
            let stored = flow.owned(view);
            for (let edge = flow.firstTo(view); edge !== 0; edge = flow.nextTo(edge)) if (this.value(flow.edge(edge - 1).from)) stored = true;
            if (!stored) continue;
            const key = this.keys.constant("0");
            this.begin(view, key);
        }
    }
}
