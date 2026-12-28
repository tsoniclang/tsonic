import { Id } from "@base/identity/id";
import type { PlaceId } from "@core/storage/place";
import type { Outline } from "@program/rows/outline";
import { base, whole } from "@program/reads/slot-access";
import { wholeSlot } from "@core/bodies/fillers";
import { FirstStore, Replace } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { BuiltInTarget, Call } from "@core/operations/call";
import { Arithmetic, Bound, Compare, Find, Not, Test } from "@core/operations/compute";
import { Choose } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { Split } from "@core/operations/split";
import { Copy, Write } from "@core/operations/transfer";
import { isLocal, isResult, isTemporary, type Slot } from "@core/storage/slot";
import { type Nesting, Site } from "@program/reads/nesting";
import { opPower } from "@syntax/tokens/operators";
import { floating } from "@types/domains/domains";
import { Binary, Cast, Invoke, NumericCall, Reference, type Expression } from "../../tree/expression.js";
import { Assign, Line } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";
import { transfer } from "../operations/transfer.js";
import { operand, whole as taken } from "./operand.js";
import type { Plan } from "./plan.js";

export function location(plan: Plan, id: OperationId): Line {
    const site = plan.program.site(plan.code.body.row(id).origin);
    const module = plan.program.module(site.module);
    if (module.language()) return new Line("", 1, 1, id.position);
    const root = plan.sourceRoot;
    const path = root.isEmpty ? "" : module.path.startsWith("/") ? module.path : root + module.path;
    const position = plan.program.position(site.module, site.start);
    return new Line(path, position.line + 1, position.column + 1, id.position);
}

function producer(nesting: Nesting, id: OperationId): OperationId | null {
    const site = nesting.at(new Site(id, 0));
    return site !== null && site.here ? site.producer : null;
}

function firstStore(code: Verified, id: OperationId): boolean {
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = code.at(starts, i);
        if (is<Replace>(code.start(start).site)) return is<FirstStore>(code.replaced(start));
    }
    return false;
}

// Only a granted, single-use operand may move. Keep the identity of the
// consumer even when several branch scopes have the same source spelling.
export class Placement {
    copies: Map<uint32, PlaceId>;
    inside: Set<uint32>;
    tests: Map<uint32, OperationId>;
    homes: Map<uint32, uint32>;
    stores: Set<uint32>;

    constructor(code: Verified, nesting: Nesting, row: mut<Routine>, outline: Outline) {
        this.copies = new Map<uint32, PlaceId>();
        this.inside = new Set<uint32>();
        this.tests = new Map<uint32, OperationId>();
        this.homes = new Map<uint32, uint32>();
        this.stores = new Set<uint32>();
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.row(id).operation;
            if (is<Compare | Not>(op)) this.inputs(code, nesting, id, row);
            if (is<Choose>(op)) this.choose(code, nesting, id, row, outline);
            if (is<Write>(op) && row.outcome === null) this.store(code, nesting, id, row);
        }
    }

    private inputs(this: mut<Placement>, code: Verified, nesting: Nesting, id: OperationId, row: mut<Routine>): void {
        const uses = code.uses(id);
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const use = code.use(code.at(uses, i));
            const at = nesting.at(new Site(id, use.order));
            if (at === null || !at.here || code.fails(at.producer)) continue;
            const source = code.body.row(at.producer).operation;
            if (!is<Copy>(source)) continue;
            const slot = whole(code.body, use.subject);
            if (slot === null || !slot.same(source.result) || !isTemporary(code.body.slot(slot))) continue;
            if (!row.slots[slot.position].type.scalar || !code.body.slot(slot).content.owned()) continue;
            this.inside.add(at.producer.position);
            this.copies.set(slot.position, source.place);
            row.omitted.add(slot.position);
        }
    }

    private choose(this: mut<Placement>, code: Verified, nesting: Nesting, id: OperationId, row: mut<Routine>, outline: Outline): void {
        const at = producer(nesting, id);
        if (at === null || code.fails(at)) return;
        const op = code.body.row(at).operation;
        if (!is<Write>(op)) {
            this.test(code, at, id, row, outline);
            return;
        }
        const slot = wholeSlot(code.body, op.place);
        if (slot === null || !isTemporary(code.body.slot(slot)) || !row.slots[slot.position].type.scalar) return;
        this.inside.add(at.position);
        this.stores.add(at.position);
        row.omitted.add(slot.position);
        this.tests.set(id.position, at);
        const from = producer(nesting, at);
        if (from !== null) this.test(code, from, id, row, outline);
    }

    private test(this: mut<Placement>, code: Verified, at: OperationId, id: OperationId, row: mut<Routine>, outline: Outline): void {
        const op = code.body.row(at).operation;
        if (!is<Compare | Test | Not | Copy>(op) || code.fails(at)) return;
        const result = op.result;
        if (!isTemporary(code.body.slot(result)) || !row.slots[result.position].type.scalar) return;
        if (!this.available(code, at, id, outline)) return;
        this.inside.add(at.position);
        this.tests.set(id.position, at);
        row.omitted.add(result.position);
    }

    // A folded operand still reads its original storage. A plain
    // release may clear that storage before the choice executes.
    private available(code: Verified, at: OperationId, id: OperationId, outline: Outline): boolean {
        if (outline.spot(at).block === outline.spot(id).block) return true;
        const uses = code.uses(at);
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const use = code.use(code.at(uses, i));
            const slot = base(code.body, use.subject);
            if (slot === null) continue;
            const source = this.copies.get(slot.position);
            const root = source === null ? slot : base(code.body, source);
            if (root !== null && !outline.within(outline.scope(code.body.slot(root).scope), id)) return false;
        }
        return true;
    }

    private store(this: mut<Placement>, code: Verified, nesting: Nesting, id: OperationId, row: mut<Routine>): void {
        const op = code.body.row(id).operation;
        if (!is<Write>(op)) return;
        const source = op.value;
        if (!is<Id<Slot>>(source)) return;
        const destination = wholeSlot(code.body, op.place);
        if (destination === null) return;
        const from = code.body.slot(source);
        const into = code.body.slot(destination);
        if (!isTemporary(from) || !from.content.owned() || !into.content.owned() || !from.type.same(into.type)) return;
        if (!isResult(into) && (!isLocal(into) || !row.slots[destination.position].storage(into.scope.position))) return;
        if (!row.slots[source.position].type.storage() || !firstStore(code, id)) return;
        const at = producer(nesting, id);
        if (at === null) return;
        const value = code.body.row(at).operation;
        if (!is<Call>(value) || value.result === null || !source.same(value.result)) return;
        this.homes.set(at.position, destination.position);
        this.stores.add(id.position);
        row.omitted.add(source.position);
    }
}

export function predicate(plan: Plan, id: OperationId, choice: Choose): Expression | null {
    const at = plan.placement.tests.get(id.position);
    if (at === null) return operand(plan.shapes, plan.code.body, choice.test);
    const op = plan.code.body.row(at).operation;
    if (is<Write>(op)) return taken(plan.shapes, op.value);
    const result = transfer(plan.shapes, plan.code, at, op, plan.placement.copies);
    if (result === null) return null;
    const { value } = move(result);
    return move(value);
}

// A propagated failure has no local site. A checked operation does, even
// when its only failing path is enabled by the target's test setting.
function checks(plan: Plan, id: OperationId, value: Expression): boolean {
    const op = plan.code.body.row(id).operation;
    if (is<Bound>(op)) return op.check(plan.test);
    if (is<Find | Split>(op)) return op.fails;
    if (is<Call>(op)) {
        const target = op.target;
        return is<BuiltInTarget>(target) && target.operation.fails(op.inputs.count);
    }
    if (is<Cast>(value)) return value.exact;
    if (is<Binary>(value)) return value.exact || value.position;
    return is<NumericCall>(value) && is<Arithmetic>(op) && !(op.operator.same(opPower) && floating(op.domain));
}

export function emitValue(plan: Plan, id: OperationId, routine: mut<Routine>, item: owned<Assign>): void {
    const home = plan.placement.homes.get(id.position);
    if (home !== null) {
        item.target = new Reference(home);
        item.install = isResult(plan.code.body.slot(new Id<Slot>(home)));
    }
    if (is<Invoke>(item.value)) item.value.operation = id.position;
    item.fails = plan.code.fails(id);
    if (checks(plan, id, item.value)) {
        item.site = routine.sites.count;
        routine.sites.add(location(plan, id));
    }
    routine.add(move(item));
}
