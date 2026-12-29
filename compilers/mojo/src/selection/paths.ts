// Lowering §33.2–4. A tag names a path, never a callee's slot.
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Fillers, wholeSlot } from "@core/bodies/fillers";
import type { Instance } from "@core/bodies/function";
import type { Support } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import { Leave, Protect, ReturnExit } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { Borrow, Write } from "@core/operations/transfer";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { ArmStep, ElementStep, FieldStep, type PlaceId, TargetStep } from "@core/storage/place";
import type { Run, VerifiedPool } from "@core/storage/run";
import { InputSlot, isTemporary, type Slot, type SlotId } from "@core/storage/slot";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { kindUInt32 } from "@types/domains/domains";

class Selected implements ImplicitlyCopyable {
    readonly grant: OperationId;
    readonly forward: SlotId | null;
    readonly callee: InstanceId | null;
    readonly rights: Run<Support, VerifiedPool>;

    constructor(
        grant: OperationId,
        forward: SlotId | null,
        callee: InstanceId | null,
        rights: Run<Support, VerifiedPool>,
    ) {
        this.grant = grant;
        this.forward = forward;
        this.callee = callee;
        this.rights = rights;
    }
}

export function returnedPosition(selection: Selection, body: uint32, code: Verified, id: OperationId): Selected | null {
    const op = code.body.row(id).operation;
    if (!is<Leave>(op) || !is<ReturnExit>(op.exit) || op.exit.value === null) {
        return null;
    }
    const uses = code.uses(id);
    if (uses.count !== 1) {
        return null;
    }
    const rights = code.use(code.at(uses, 0)).support;
    if (rights.count === 0) {
        return null;
    }
    const grant = code.support(code.at(rights, 0)).grant;
    if (grant === null) {
        return null;
    }
    for (let i: uint32 = 0; i < rights.count; i += 1) {
        const right = code.support(code.at(rights, i));
        const slot = wholeSlot(code.body, right.at);
        if (
            right.grant === null ||
            !right.grant.same(grant) ||
            right.parent !== null ||
            slot === null ||
            !slot.same(op.exit.value)
        ) {
            return null;
        }
    }
    const from = code.body.row(grant).operation;
    if (is<Call>(from) && from.result !== null && isTemporary(code.body.slot(from.result))) {
        const callee = selection.index.target(body, grant, from);
        if (is<Id<InstanceKey>>(callee)) {
            return new Selected(grant, from.result, callee, rights);
        }
    }
    if (!is<Borrow>(from) || rights.count !== 1) {
        return null;
    }
    const place = code.body.place(from.place);
    if (place.steps.count === 0 || !is<TargetStep>(code.body.step(code.body.at(place.steps, 0)))) {
        return null;
    }
    return new Selected(grant, null, null, rights);
}

export function initialized(code: Verified, fillers: Fillers, slot: SlotId, call: OperationId): boolean {
    const by = fillers.source(slot);
    if (by === null) {
        return false;
    }
    if (by.same(call)) {
        return true;
    }
    const write = code.body.row(by).operation;
    if (!is<Write>(write) || !is<Id<Slot>>(write.value)) {
        return false;
    }
    const source = fillers.source(write.value);
    return source !== null && source.same(call);
}

export function supports(code: Verified, rights: Run<Support, VerifiedPool>, slot: SlotId): boolean {
    for (let i: uint32 = 0; i < rights.count; i += 1) {
        const root = wholeSlot(code.body, code.support(code.at(rights, i)).backing);
        if (root !== null && root.same(slot)) {
            return true;
        }
    }
    return false;
}

// Read only the shape of the steps in the producing body. The runtime key replaces its selector.
export class Route implements ImplicitlyCopyable {
    readonly input: uint32;
    readonly producer: InstanceId;
    readonly place: PlaceId;
    constructor(input: uint32, producer: InstanceId, place: PlaceId) {
        this.input = input;
        this.producer = producer;
        this.place = place;
    }
}

function sameRoute(program: Program, left: Route, right: Route): boolean {
    if (left.input !== right.input) {
        return false;
    }
    const a: borrow<Verified> = program.instance(left.producer).code;
    const b: borrow<Verified> = program.instance(right.producer).code;
    const first = a.body.place(left.place).steps;
    const second = b.body.place(right.place).steps;
    if (first.count !== second.count) {
        return false;
    }
    for (let i: uint32 = 1; i < first.count; i += 1) {
        const x = a.body.step(a.body.at(first, i));
        const y = b.body.step(b.body.at(second, i));
        if (is<FieldStep>(x) && is<FieldStep>(y) && x.position === y.position) {
            continue;
        }
        if (is<ArmStep>(x) && is<ArmStep>(y) && x.type.same(y.type)) {
            continue;
        }
        if (!is<ElementStep>(x) || !is<ElementStep>(y)) {
            return false;
        }
    }
    return true;
}

function forwarded(
    code: Verified,
    fillers: Fillers,
    call: Call,
    rights: Run<Support, VerifiedPool>,
    route: Route,
): Route | null {
    if (route.input >= call.inputs.count) {
        return null;
    }
    const actual = code.body.taken(code.body.at(call.inputs, route.input));
    if (!is<Id<Slot>>(actual)) {
        return null;
    }
    const loan = fillers.lent(actual);
    if (loan === null) {
        return null;
    }
    const place = code.body.place(loan.place);
    const root = place.root;
    if (
        !is<Id<Slot>>(root) ||
        place.steps.count !== 1 ||
        !is<TargetStep>(code.body.step(code.body.at(place.steps, 0)))
    ) {
        return null;
    }
    if (!supports(code, rights, root)) {
        return null;
    }
    const input = code.body.slot(root).role;
    return is<InputSlot>(input) ? new Route(input.position, route.producer, route.place) : null;
}

export class Paths implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;
    readonly depth: uint32;
    constructor(first: uint32, count: uint32, depth: uint32) {
        this.first = first;
        this.count = count;
        this.depth = depth;
    }

    wide(): boolean {
        return this.depth === 1 && this.count > 1;
    }
}

// Zero is unseen. One is a cycle or an unsupported path. Completed sets start at two.
export class Returns {
    private seen: Uint32Vector;
    private sets: List<Paths>;
    private routes: List<Route>;
    // A direct return has one tag. A forwarding return has a run of
    // tags, one for each alternative in the producer's order.
    private tags: PairIndex;
    private mapped: Uint32Vector;

    constructor(program: Program) {
        this.seen = zeros(program.instances());
        this.sets = createList<Paths>();
        this.routes = createList<Route>();
        this.tags = new PairIndex();
        this.mapped = new Uint32Vector(0xffff_ffff);
    }

    paths(body: uint32): Paths {
        return rowAt(this.sets, this.seen.at(body) - 2);
    }
    route(paths: Paths, offset: uint32): Route {
        return rowAt(this.routes, paths.first + offset);
    }
    tag(body: uint32, exit: OperationId, alternative: uint32): uint32 {
        const tag = this.tags.lookup(body, exit.position);
        if (tag === null) {
            throw new Error("A position return needs its own path");
        }
        return this.mapped.at(tag + alternative);
    }

    private include(this: mut<Returns>, program: Program, routes: mut<List<Route>>, route: Route): void {
        let offset: uint32 = 0;
        while (offset < rowCount(routes) && !sameRoute(program, rowAt(routes, offset), route)) {
            offset += 1;
        }
        if (offset === rowCount(routes)) {
            appendRow(routes, route);
        }
        this.mapped.append(offset);
    }

    collect(this: mut<Returns>, program: Program, selection: Selection, target: InstanceId): Paths | null {
        const prior = this.seen.at(target.position);
        if (prior !== 0) {
            return prior === 1 ? null : this.paths(target.position);
        }
        this.seen.replace(target.position, 1);
        const item: borrow<Instance> = program.instance(target);
        if (item.form.waits || item.form.yields || item.signature.content.owned()) {
            return null;
        }
        const code: borrow<Verified> = item.code;
        let routes = createList<Route>();
        let depth: uint32 = 0;
        let fillers: Fillers | null = null;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.row(id).operation;
            if (is<Protect>(op) && op.finalizer !== null) {
                return null;
            }
            if (!is<Leave>(op) || !is<ReturnExit>(op.exit) || op.exit.value === null) {
                continue;
            }
            const selected = returnedPosition(selection, selection.bodies.instance(target), code, id);
            if (selected === null) {
                return null;
            }
            const from = code.body.row(selected.grant).operation;
            if (is<Borrow>(from)) {
                const root = code.body.place(from.place).root;
                if (!is<Id<Slot>>(root)) {
                    return null;
                }
                const input = code.body.slot(root).role;
                if (!is<InputSlot>(input)) {
                    return null;
                }
                const steps = code.body.place(from.place).steps;
                let indices: uint32 = 0;
                for (let i: uint32 = 1; i < steps.count; i += 1) {
                    const step = code.body.step(code.body.at(steps, i));
                    if (is<FieldStep | ArmStep>(step)) {
                        continue;
                    }
                    if (!is<ElementStep>(step)) {
                        return null;
                    }
                    const key = step.index;
                    if (is<Id<Slot>>(key) && !program.types.kind(code.body.slot(key).type).same(kindUInt32)) {
                        return null;
                    }
                    indices += 1;
                }
                if (indices > depth) {
                    depth = indices;
                }
                this.tags.insert(target.position, id.position, this.mapped.count());
                this.include(program, routes, new Route(input.position, target, from.place));
                continue;
            }
            const callee = selected.callee;
            if (!is<Call>(from) || callee === null) {
                return null;
            }
            if (fillers === null) {
                fillers = new Fillers(code.body);
            }
            if (!initialized(code, fillers, op.exit.value, selected.grant)) {
                return null;
            }
            const nested = this.collect(program, selection, callee);
            if (nested === null) {
                return null;
            }
            if (nested.depth > depth) {
                depth = nested.depth;
            }
            this.tags.insert(target.position, id.position, this.mapped.count());
            for (let offset: uint32 = 0; offset < nested.count; offset += 1) {
                const route = forwarded(code, fillers, from, selected.rights, this.route(nested, offset));
                if (route === null) {
                    return null;
                }
                this.include(program, routes, route);
            }
        }
        if (rowCount(routes) === 0) {
            return null;
        }
        const set = new Paths(rowCount(this.routes), rowCount(routes), depth);
        for (let i: uint32 = 0; i < set.count; i += 1) {
            appendRow(this.routes, rowAt(routes, i));
        }
        this.seen.replace(target.position, rowCount(this.sets) + 2);
        appendRow(this.sets, set);
        return set;
    }
}
