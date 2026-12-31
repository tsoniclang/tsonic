// Part 24 §2. Unselected implementations and captures owe no release
// through a private interface or callable in this selection.
import { Id } from "../../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import { type borrow, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { kindBlock, kindCallable, kindInterface } from "../../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { BodyList } from "../../rows/body-list.js";
import type { DemandIndex } from "../../rows/demand.js";
import type { Program } from "../../rows/program.js";
import type { StorageScope, StorageUses } from "./storage.js";
import type { Body } from "../../../core/bodies/body.js";
import type { ClosureId, ClosureKey } from "../../../core/storage/key.js";
import type { Slot, SlotId } from "../../../core/storage/slot.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { CapturePart, copiedHandle, ImplementationPart, type TypeEdge } from "../../types/type-contents.js";
import type { Context } from "./cycles.js";
import type { Dispatch } from "./dispatch.js";

// Zero means no supplier. Retain the largest requirement on each node.
const noEnvironment: uint32 = 1;
const internalParts: uint32 = 2;
const externalSupplier: uint32 = 3;

function suppliers(program: Program, bodies: BodyList, dispatch: Dispatch): Uint32Vector {
    let result = zeros(dispatch.nodes.count);
    for (let i: uint32 = 0; i < dispatch.count(); i += 1) {
        const source = dispatch.source(i);
        const target = dispatch.target(i);
        let requirement = noEnvironment;
        if (source >= bodies.count) {
            requirement = externalSupplier;
        } else if (source >= bodies.instances && bodies.code(program, source).body.captures.count !== 0) {
            requirement = internalParts;
        }
        if (requirement > result.at(target)) {
            result.replace(target, requirement);
        }
    }
    return move(result);
}

export function ownedPart(
    bodies: BodyList,
    index: DemandIndex,
    dispatch: Dispatch,
    type: TypeId,
    edge: TypeEdge,
): boolean {
    const path = edge.path;
    if (!edge.owned) {
        return false;
    }
    if (is<CapturePart>(path)) {
        return dispatch.supplies(bodies.closure(path.closure), type);
    }
    return !is<ImplementationPart>(path) || (index.delivery(path.delivery) && index.ownsDelivery(path.delivery));
}

function parts(context: Context, index: DemandIndex, dispatch: Dispatch, known: mut<Uint32Vector>): Graph {
    const count = context.program.types.count();
    let selected = new Graph(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const type = new Id<TypeRow>(i);
        for (let e = context.contents.first(type); e !== 0; e = context.contents.next(e)) {
            const edge = context.contents.edge(e);
            const path = edge.path;
            if (is<ImplementationPart>(path) && index.delivery(path.delivery)) {
                // A loan identifies its supplier but leaves the end with the lender.
                const node = dispatch.nodes.value(type);
                if (known.at(node) < internalParts) {
                    known.replace(node, internalParts);
                }
            }
            if (ownedPart(context.bodies, index, dispatch, type, edge)) {
                selected.connect(edge.type.position, i);
            }
        }
    }
    return move(selected);
}

function captured(program: Program, closure: ClosureId, work: Uint32Vector): boolean {
    const body: borrow<Body> = program.closure(closure).code.body;
    for (let i: uint32 = 0; i < body.captures.count; i += 1) {
        const slot = body.slot(body.at(body.captures, i));
        if (slot.content.owned() && work.at(slot.type.position) !== 0) {
            return true;
        }
    }
    return false;
}

function emptyLocals(context: Context, scope: StorageScope, storage: StorageUses, work: Uint32Vector): PairIndex {
    const locals: borrow<PairIndex> = scope.dispatch.locals;
    let empty = new PairIndex();
    for (let i: uint32 = 0; i < locals.count(); i += 1) {
        const number = locals.leftAt(i);
        const slot = new Id<Slot>(locals.rightAt(i));
        if (storage.replaces(scope.loans.nodes.slot(number, slot))) {
            continue;
        }
        const code = context.bodies.code(context.program, number);
        const type = code.body.slot(slot).type;
        const closure = new Id<ClosureKey>(locals.valueAt(i));
        if (!context.contents.hasExplicitHook(type) && !captured(context.program, closure, work)) {
            empty.insert(number, slot.position, 1);
        }
    }
    return move(empty);
}

export class SelectedEnds {
    private readonly owners: Graph;
    private readonly locals: PairIndex;
    private readonly internal: Uint32Vector;
    private readonly empty: Uint32Vector;
    private readonly work: Uint32Vector;

    constructor(context: Context, scope: StorageScope, storage: StorageUses) {
        const index: borrow<DemandIndex> = scope.scope.index;
        const dispatch: borrow<Dispatch> = scope.dispatch;
        const program: borrow<Program> = context.program;
        let selected = suppliers(program, context.bodies, dispatch);
        const edges = parts(context, index, dispatch, selected);
        const count = program.types.count();
        let empty = zeros(count);
        let internal = zeros(count);
        let work = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                continue;
            }
            const kind = program.types.kind(type);
            if (kind.same(kindBlock) || copiedHandle(program, type)) {
                empty.replace(i, 1);
                continue;
            }
            if ((kind.same(kindCallable) || kind.same(kindInterface)) && !scope.scope.outside.gives(type)) {
                const known = selected.at(dispatch.nodes.value(type));
                const plan = program.rows.cleanup(type);
                if ((known === noEnvironment || known === internalParts) && (plan === null || plan.hook === null)) {
                    internal.replace(i, 1);
                    if (known === noEnvironment) {
                        empty.replace(i, 1);
                    }
                    continue;
                }
            }
            if (context.contents.directVisible(type)) {
                work.replace(i, 1);
            }
        }
        edges.spreadExcept(work, empty);
        this.owners = move(edges);
        this.internal = move(internal);
        this.empty = move(empty);
        this.locals = emptyLocals(context, scope, storage, work);
        this.work = move(work);
    }

    captures(program: Program, closure: ClosureId): boolean {
        return captured(program, closure, this.work);
    }

    emptyLocal(body: uint32, slot: SlotId): boolean {
        return this.locals.lookup(body, slot.position) !== null;
    }

    owned(): borrow<Graph, this> {
        return this.owners;
    }

    closed(type: TypeId): boolean {
        return this.internal.at(type.position) !== 0;
    }

    environmentFree(type: TypeId): boolean {
        return this.empty.at(type.position) !== 0;
    }
    visible(type: TypeId): boolean {
        return this.work.at(type.position) !== 0;
    }

    spread(active: mut<Uint32Vector>): void {
        this.owners.spreadExcept(active, this.empty);
    }
}
