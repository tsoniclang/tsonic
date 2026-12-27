import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { TypeRow, TypeId } from "@types/rows/type-rows";
import { wholeSlot } from "@core/bodies/fillers";
import type { Verified } from "@core/bodies/verified";
import type { Body } from "@core/bodies/body";
import { Begin, Complete } from "@core/operations/build";
import { BuiltInTarget, Call } from "@core/operations/call";
import { Compare } from "@core/operations/compute";
import type { OperationRow } from "@core/operations/operation";
import { type Operand, type Place, type PlaceId, SharedStep, TargetStep } from "@core/storage/place";
import { isResult, type Slot, type SlotId } from "@core/storage/slot";
import { Split } from "@core/operations/split";
import { Borrow, Copy, Write } from "@core/operations/transfer";
import type { Program } from "@program/rows/program";
import { familyList, familyMap } from "@types/builtins/operations";
import { compareIdentity, PlainSubject } from "@types/domains/operators";
import { mutablePassing } from "@types/rows/type-rows";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import type { Selection } from "@program/targets/selection/selection";
import type { SharedOwners } from "@program/targets/shared-owners";
import { Outside } from "@program/types/outside";
import { replaces } from "./model/input.js";
import { written } from "@program/rows/order";
import { rootType, stepAt, storageDepth, typeAfter } from "./model/place.js";
import { ArrayShape, ObjectShape, HandleShape, ListShape, MapShape, ResourceShape, type Shape, type Shapes, SliceShape, ViewShape } from "./model/shape.js";

// Finds the types whose objects never change after they are complete. Two owners can share such an object, also with code
// outside the program, which may change only what the declared types let it change.
export class FixedTypes {
    private changed: Uint32Vector;

    constructor(program: Program, shapes: Shapes, selected: Selection, owners: SharedOwners) {
        const count = program.types.count();
        this.changed = zeros(count);
        const outside = new Outside(program, selected.bodies, selected.contents, selected.index);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            if (!shapes.closed(type)) continue;
            const shape = shapes.at(type);
            // A foreign implementation can retain a mutable value in either
            // direction. Owners also includes the concrete types behind views.
            if (is<ResourceShape | ViewShape>(shape) ||
                ((outside.crosses(type) || owners.reached(type)) && open(program, shape))) this.changed.replace(i, 1);
        }
        for (let i: uint32 = 0; i < selected.bodies.count; i += 1) {
            if (selected.index.body(i)) this.body(program, shapes, selected.bodies.code(program, i));
        }
        // A borrowed part can expose a change just as an owned part can.
        selected.contents.named().spread(this.changed);
    }

    fixed(type: TypeId): boolean { return this.changed.at(type.position) === 0; }

    private body(this: mut<FixedTypes>, program: Program, shapes: Shapes, code: Verified): void {
        const body: borrow<Body> = code.body;
        const order = written(body, body.root);
        const shown = handedOut(body);
        // Slots with an object that is not complete yet. The one of a constructor stays so in the whole body.
        let building = zeros(body.slotCount());
        for (let position: uint32 = 0; position < order.count(); position += 1) {
            const id = order.at(position);
            if (!code.reached(id)) continue;
            const operation = body.row(id).operation;
            if (is<Begin>(operation)) {
                const kept = shown && isResult(body.slot(operation.result));
                building.replace(operation.result.position, kept ? 0 : 1);
            }
            else if (is<Complete>(operation)) building.replace(operation.object.position, 0);
            else if (is<Write>(operation)) {
                const place = body.place(operation.place);
                const root = place.root;
                if (is<Id<Slot>>(root) && place.steps.count === 1 && building.at(root.position) !== 0 && !replaces(code, id)) continue;
                this.change(program, shapes, body, operation.place);
            } else if (is<Borrow>(operation)) {
                if (operation.access.mutable()) this.change(program, shapes, body, operation.place);
            } else if (is<Compare>(operation)) this.compare(program, shapes, body, operation);
            else if (is<Call>(operation)) this.call(operation);
            else if (is<Split>(operation)) this.split(body, operation);
        }
    }

    // A list and a map are changed by their operations, and an array by a part for change.
    private call(this: mut<FixedTypes>, call: Call): void {
        const target = call.target;
        if (!is<BuiltInTarget>(target) || !(target.operation.family.same(familyList) || target.operation.family.same(familyMap))) return;
        if (target.operation.inputs.at(0).same(mutablePassing)) this.changed.replace(target.type.position, 1);
    }

    // The halves are loans of the elements.
    private split(this: mut<FixedTypes>, body: Body, split: Split): void {
        const row = body.slot(split.source);
        if (row.content.mutable()) this.changed.replace(row.type.position, 1);
    }

    // The object that directly contains the storage of the place.
    private change(this: mut<FixedTypes>, program: Program, shapes: Shapes, body: Body, id: PlaceId): void {
        const place = body.place(id);
        const root = rootType(program, body, place);
        const depth = storageDepth(body, shapes, place, root);
        if (depth === 0) return;
        const last = stepAt(body, place, depth - 1);
        if (is<TargetStep>(last)) return;
        // Each member can be the object.
        for (let position: uint32 = 0; is<SharedStep>(last) && position < last.fields.count; position += 1) {
            this.changed.replace(body.member(body.at(last.fields, position)).member.position, 1);
        }
        this.changed.replace(typeAfter(body, place, depth - 1, root).position, 1);
    }

    private compare(this: mut<FixedTypes>, program: Program, shapes: Shapes, body: Body, compare: Compare): void {
        const subject = compare.subject;
        if (!is<PlainSubject>(subject) || !subject.same(compareIdentity)) return;
        this.identity(program, shapes, body, compare.left);
        this.identity(program, shapes, body, compare.right);
    }

    // A copy of a handle is the same object, so its copies stay equal.
    private identity(this: mut<FixedTypes>, program: Program, shapes: Shapes, body: Body, operand: Operand): void {
        if (!is<Id<Place>>(operand)) throw new Error("Expected a place for an identity comparison");
        const place = body.place(operand);
        const type = typeAfter(body, place, place.steps.count, rootType(program, body, place));
        if (!is<HandleShape>(shapes.at(type))) this.changed.replace(type.position, 1);
    }
}

// Whether outside code may change an object of this type itself. Resources and views count as changed everywhere.
function open(program: Program, shape: Shape): boolean {
    if (is<ArrayShape | ListShape | MapShape | SliceShape>(shape)) return true;
    if (!is<ObjectShape>(shape)) return false;
    const fields = shape.fields;
    for (let position: uint32 = 0; position < fields.count; position += 1) {
        if (!program.field(program.at(fields, position)).frozen) return true;
    }
    return false;
}

// The object that a constructor builds, or null in another function.
function constructed(body: Body): SlotId | null {
    const allOperations = body.operationCount();
    for (let position: uint32 = 0; position < allOperations; position += 1) {
        const operation = body.row(new Id<OperationRow>(position)).operation;
        if (is<Begin>(operation) && isResult(body.slot(operation.result))) return operation.result;
    }
    return null;
}

// Whether a constructor copies or lends its object as a whole, so that a later write can be seen from outside.
function handedOut(body: Body): boolean {
    const result = constructed(body);
    if (result === null) return false;
    const allOperations = body.operationCount();
    for (let position: uint32 = 0; position < allOperations; position += 1) {
        const operation = body.row(new Id<OperationRow>(position)).operation;
        const place = is<Copy>(operation) ? operation.place : is<Borrow>(operation) ? operation.place : null;
        if (place === null) continue;
        const slot = wholeSlot(body, place);
        if (slot !== null && slot.same(result)) return true;
    }
    return false;
}
