import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { TypeRow, TypeId } from "@types/rows/type-rows";
import type { Body } from "@core/bodies/body";
import { Begin, Complete } from "@core/operations/build";
import { BuiltInTarget, Call } from "@core/operations/call";
import { Compare } from "@core/operations/compute";
import type { DeliveryKey, ExternalKey } from "@core/storage/key";
import type { OperationRow } from "@core/operations/operation";
import { type Operand, type Place, type PlaceId, SharedStep, TargetStep } from "@core/storage/place";
import { isResult, type Slot, type SlotId } from "@core/storage/slot";
import { Split } from "@core/operations/split";
import { Borrow, Copy, Write } from "@core/operations/transfer";
import type { Entry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { CallSignature } from "@core/storage/signature";
import { familyList, familyMap } from "@types/builtins/operations";
import { compareIdentity, PlainSubject } from "@types/domains/operators";
import { mutablePassing } from "@types/rows/type-rows";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { BodyList } from "@program/rows/body-list";
import { written } from "@program/rows/order";
import { rootType, stepAt, storageDepth, typeAfter } from "./model/place.js";
import { ArrayShape, ObjectShape, FunctionShape, HandleShape, ListShape, MapShape, ResourceShape, type Shape, type Shapes, SliceShape, UnionShape, ViewShape } from "./model/shape.js";

// Finds the types whose objects never change after they are complete. Two owners can share such an object, also with code
// outside the program, which may change only what the declared types let it change.
export class FixedTypes {
    // From a type to the types inside it, and back.
    private inside: Graph;
    private around: Graph;
    // Types that code outside the program sees.
    private outside: Uint32Vector;
    private changed: Uint32Vector;

    constructor(program: Program, shapes: Shapes, bodies: BodyList) {
        const count = program.types.count();
        this.inside = new Graph(count);
        this.around = new Graph(count);
        this.outside = zeros(count);
        this.changed = zeros(count);
        for (let position: uint32 = 0; position < count; position += 1) {
            const type = new Id<TypeRow>(position);
            if (shapes.closed(type)) this.parts(program, shapes, type);
        }
        for (let body: uint32 = 0; body < bodies.count; body += 1) this.body(program, shapes, bodies.code(program, body).body);
        this.views(program);
        this.boundary(program);
        this.solve(program, shapes);
    }

    fixed(type: TypeId): boolean { return this.changed.at(type.position) === 0; }

    private solve(this: mut<FixedTypes>, program: Program, shapes: Shapes): void {
        this.inside.spread(this.outside);
        for (let position: uint32 = 0; position < this.outside.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (this.outside.at(position) === 0 || !shapes.closed(type)) continue;
            if (open(program, shapes.at(type))) this.changed.replace(position, 1);
        }
        this.around.spread(this.changed);
    }

    // The object of the outer type leads to one of the inner type.
    private contain(this: mut<FixedTypes>, outer: TypeId, inner: TypeId): void {
        this.inside.connect(outer.position, inner.position);
        this.around.connect(inner.position, outer.position);
    }

    private parts(this: mut<FixedTypes>, program: Program, shapes: Shapes, type: TypeId): void {
        const shape = shapes.at(type);
        if (is<ObjectShape>(shape)) {
            const fields = shape.fields;
            for (let position: uint32 = 0; position < fields.count; position += 1) {
                this.contain(type, program.rows.fields.at(program.rows.pool.at(fields, position)).type);
            }
        } else if (is<ArrayShape>(shape)) this.contain(type, shape.element);
        else if (is<ListShape>(shape)) this.contain(type, shape.element);
        else if (is<SliceShape>(shape)) this.contain(type, shape.element);
        else if (is<MapShape>(shape)) {
            const value = shape.value;
            if (value !== null) this.contain(type, value);
        }
        else if (is<UnionShape>(shape)) {
            for (let position: uint32 = 0; position < shape.count; position += 1) {
                this.contain(type, program.types.alternative(type, position));
            }
        } else if (is<ResourceShape>(shape)) {
            this.changed.replace(type.position, 1);
            const payload = shape.payload;
            if (payload !== null) this.inside.connect(type.position, payload.position);
        } else if (is<ViewShape>(shape)) this.changed.replace(type.position, 1);
        else if (is<FunctionShape>(shape)) this.functionParts(program, type);
    }

    // A function does not contain its inputs, but code outside sees them.
    private functionParts(this: mut<FixedTypes>, program: Program, type: TypeId): void {
        for (let position: uint32 = 0; position < program.types.parameterCount(type); position += 1) {
            this.inside.connect(type.position, program.types.parameterType(type, position).position);
        }
        this.inside.connect(type.position, program.types.resultType(type).position);
    }

    private body(this: mut<FixedTypes>, program: Program, shapes: Shapes, body: Body): void {
        const order = written(body.rows, body.root);
        const shown = handedOut(body);
        // Slots with an object that is not complete yet. The one of a constructor stays so in the whole body.
        let building = zeros(body.rows.slots.count());
        for (let position: uint32 = 0; position < order.count(); position += 1) {
            const operation = body.rows.operations.at(order.at(position)).operation;
            if (is<Begin>(operation)) {
                const kept = shown && isResult(body.rows.slots.at(operation.result));
                building.replace(operation.result.position, kept ? 0 : 1);
            }
            else if (is<Complete>(operation)) building.replace(operation.object.position, 0);
            else if (is<Write>(operation)) {
                if (!construction(body, building, operation.place)) this.change(program, shapes, body, operation.place);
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
        const row = body.rows.slots.at(split.source);
        if (row.content.mutable()) this.changed.replace(row.type.position, 1);
    }

    // The object that directly contains the storage of the place.
    private change(this: mut<FixedTypes>, program: Program, shapes: Shapes, body: Body, id: PlaceId): void {
        const place = body.rows.places.at(id);
        const root = rootType(program, body.rows, place);
        const depth = storageDepth(body.rows, shapes, place, root);
        if (depth === 0) return;
        const last = stepAt(body.rows, place, depth - 1);
        if (is<TargetStep>(last)) return;
        // Each member can be the object.
        for (let position: uint32 = 0; is<SharedStep>(last) && position < last.fields.count; position += 1) {
            this.changed.replace(body.rows.members.at(body.rows.pool.at(last.fields, position)).member.position, 1);
        }
        this.changed.replace(typeAfter(body.rows, place, depth - 1, root).position, 1);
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
        const place = body.rows.places.at(operand);
        const type = typeAfter(body.rows, place, place.steps.count, rootType(program, body.rows, place));
        if (!is<HandleShape>(shapes.at(type))) this.changed.replace(type.position, 1);
    }

    // Code that sees an interface can reach every class behind it, and what its functions take and return.
    private views(this: mut<FixedTypes>, program: Program): void {
        for (let position: uint32 = 0; position < program.rows.deliveries.count(); position += 1) {
            const delivery = program.rows.deliveries.at(new Id<DeliveryKey>(position));
            this.inside.connect(delivery.seen.position, delivery.concrete.position);
            for (let member: uint32 = 0; member < delivery.functions.count; member += 1) {
                const instance = program.rows.pool.at(delivery.functions, member);
                this.reach(program, delivery.seen, program.rows.instances.at(instance).signature);
            }
        }
    }

    private reach(this: mut<FixedTypes>, program: Program, seen: TypeId, signature: CallSignature): void {
        for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
            this.inside.connect(seen.position, program.rows.inputs.at(program.rows.pool.at(signature.inputs, position)).type.position);
        }
        this.inside.connect(seen.position, signature.result.position);
    }

    private boundary(this: mut<FixedTypes>, program: Program): void {
        for (let position: uint32 = 0; position < program.rows.externals.count(); position += 1) {
            this.visible(program, program.rows.externals.at(new Id<ExternalKey>(position)).signature);
        }
        for (let position: uint32 = 0; position < program.rows.entries.count(); position += 1) {
            const entry = program.rows.entries.at(new Id<Entry>(position));
            this.visible(program, program.rows.instances.at(entry.instance).signature);
        }
    }

    private visible(this: mut<FixedTypes>, program: Program, signature: CallSignature): void {
        for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
            this.outside.replace(program.rows.inputs.at(program.rows.pool.at(signature.inputs, position)).type.position, 1);
        }
        this.outside.replace(signature.result.position, 1);
    }
}

// Whether outside code may change an object of this type itself. Resources and views count as changed everywhere.
function open(program: Program, shape: Shape): boolean {
    if (is<ArrayShape | ListShape | MapShape | SliceShape>(shape)) return true;
    if (!is<ObjectShape>(shape)) return false;
    const fields = shape.fields;
    for (let position: uint32 = 0; position < fields.count; position += 1) {
        if (!program.rows.fields.at(program.rows.pool.at(fields, position)).frozen) return true;
    }
    return false;
}

// The object that a constructor builds, or null in another function.
function constructed(body: Body): SlotId | null {
    const allOperations = body.rows.operations.count();
    for (let position: uint32 = 0; position < allOperations; position += 1) {
        const operation = body.rows.operations.at(new Id<OperationRow>(position)).operation;
        if (is<Begin>(operation) && isResult(body.rows.slots.at(operation.result))) return operation.result;
    }
    return null;
}

// Whether a constructor copies or lends its object as a whole, so that a later write can be seen from outside.
function handedOut(body: Body): boolean {
    const result = constructed(body);
    if (result === null) return false;
    const allOperations = body.rows.operations.count();
    for (let position: uint32 = 0; position < allOperations; position += 1) {
        const operation = body.rows.operations.at(new Id<OperationRow>(position)).operation;
        if (is<Copy>(operation)) {
            if (whole(body, operation.place, result)) return true;
        } else if (is<Borrow>(operation)) {
            if (whole(body, operation.place, result)) return true;
        }
    }
    return false;
}

function whole(body: Body, id: PlaceId, slot: SlotId): boolean {
    const place = body.rows.places.at(id);
    const root = place.root;
    return place.steps.count === 0 && is<Id<Slot>>(root) && root.same(slot);
}

// The first write of a field while the object is built.
function construction(body: Body, building: Uint32Vector, id: PlaceId): boolean {
    const place = body.rows.places.at(id);
    const root = place.root;
    return is<Id<Slot>>(root) && place.steps.count === 1 && building.at(root.position) !== 0;
}
