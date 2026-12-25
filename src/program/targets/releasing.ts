import { Circles } from "../../base/order/circles.js";
import { Graph } from "../../base/order/graph.js";
import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { ClosureBuild } from "../../core/operations/build.js";
import type { DeliveryKey } from "../../core/storage/key.js";
import { type Cleanup, partType } from "../../core/storage/layout.js";
import type { OperationRow } from "../../core/operations/operation.js";
import type { Slot } from "../../core/storage/slot.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import { type Call, elementUse } from "../../core/operations/call.js";
import type { Types } from "../../types/formation/formation.js";
import { insideAt, produces } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { BodyList } from "../rows/body-list.js";
import type { Program } from "../rows/program.js";
import { TypeContents } from "../types/type-contents.js";

// The call itself releases these values, even when it only borrows the collection.
export function releasedElement(types: Types, call: Call): TypeId | null {
    const target = elementUse(call.target);
    if (target === null || !target.operation.effect.elements.releases) return null;
    const at = insideAt(types.kind(target.type));
    return at === null ? null : types.argument(target.type, at);
}

// From a type to a type that does not show that a value of it owns the first one. A function type owns what any arrow of this
// type has captured, and an interface what any class behind it owns.
function hidden(program: Program, bodies: BodyList, owners: mut<Graph>): void {
    for (let position: uint32 = 0; position < program.rows.deliveries.count(); position += 1) {
        const delivery = program.rows.deliveries.at(new Id<DeliveryKey>(position));
        owners.connect(delivery.concrete.position, delivery.seen.position);
    }
    for (let body: uint32 = 0; body < bodies.count; body += 1) captured(bodies.code(program, body).body.rows, owners);
}

function captured(rows: BodyRows, owners: mut<Graph>): void {
    for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
        const build = rows.operations.at(new Id<OperationRow>(position)).operation;
        if (!is<ClosureBuild>(build)) continue;
        const type = rows.slots.at(build.result).type;
        for (let capture: uint32 = 0; capture < build.captures.count; capture += 1) {
            const value = rows.captures.at(rows.pool.at(build.captures, capture)).value;
            if (is<Id<Slot>>(value) && rows.slots.at(value).content.owned()) owners.connect(rows.slots.at(value).type.position, type.position);
        }
    }
}

// From a type to the types that own a value of it. Closing a task or a sequence is a call of its body, and no part of the
// release of what is around it.
function storage(program: Program, bodies: BodyList): Graph {
    let owners = new Graph(program.types.count());
    const contents = new TypeContents(program);
    const owned: borrow<Graph> = contents.owned();
    for (let part: uint32 = 0; part < owned.count(); part += 1) {
        for (let edge = owned.first(part); edge !== 0; edge = owned.next(edge)) {
            const owner = owned.target(edge);
            if (!produces(program.types.kind(new Id<TypeRow>(owner)))) owners.connect(part, owner);
        }
    }
    hidden(program, bodies, owners);
    return move(owners);
}

// Which types have a release that does something, and which types can own each other. The order of the parts of a release is
// in the cleanup of the program.
export class Releasing {
    private active: Uint32Vector;
    private throwing: Uint32Vector;
    // One for a type whose own hook can end with an error.
    private hooks: Uint32Vector;
    private readonly circles: Circles;

    // `own` has one for each type for which the platform itself has something to do.
    constructor(program: Program, bodies: BodyList, own: Uint32Vector) {
        const count = program.types.count();
        this.active = zeros(count);
        this.throwing = zeros(count);
        this.hooks = zeros(count);
        this.circles = new Circles(storage(program, bodies));
        for (let position: uint32 = 0; position < count; position += 1) if (own.at(position) !== 0) this.active.replace(position, 1);
        // From a type to the types whose release releases it.
        let releases = new Graph(count);
        hidden(program, bodies, releases);
        for (let position: uint32 = 0; position < program.rows.cleanups.count(); position += 1) {
            this.cleanup(program, bodies, program.rows.cleanups.at(new Id<Cleanup>(position)), releases);
        }
        releases.spread(this.active);
        releases.spread(this.throwing);
    }

    // Whether a release of this type does something.
    has(type: TypeId): boolean { return this.active.at(type.position) !== 0; }

    // Whether it can end with an error. Then what follows it has to be protected.
    throws(type: TypeId): boolean { return this.throwing.at(type.position) !== 0; }

    // Whether the hook of the type can, without what the parts do.
    hookThrows(type: TypeId): boolean { return this.hooks.at(type.position) !== 0; }

    // The types of a group can own each other at any depth. Null if a value of the type cannot own another one of it.
    group(type: TypeId): uint32 | null { return this.circles.of(type.position); }

    private cleanup(this: mut<Releasing>, program: Program, bodies: BodyList, cleanup: Cleanup, releases: mut<Graph>): void {
        const type = cleanup.type.position;
        // Closing runs a body, which can fail.
        if (produces(program.types.kind(cleanup.type))) this.throwing.replace(type, 1);
        for (let position: uint32 = 0; position < cleanup.parts.count; position += 1) {
            const part = program.rows.parts.at(program.rows.pool.at(cleanup.parts, position));
            releases.connect(partType(part).position, type);
        }
        const hook = cleanup.hook;
        if (hook === null) return;
        this.active.replace(type, 1);
        if (!bodies.code(program, bodies.instance(hook)).facts.fails) return;
        this.hooks.replace(type, 1);
        this.throwing.replace(type, 1);
    }
}
