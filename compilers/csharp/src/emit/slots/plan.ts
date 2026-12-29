import type { DemandIndex } from "@program/rows/demand";
import type { PlaceId } from "@core/storage/place";
import { base, whole } from "@program/reads/slot-access";
import { wholeSlot } from "@core/bodies/fillers";
import { Call } from "@core/operations/call";
import { Compare, Not, Test } from "@core/operations/compute";
import type { OperationId } from "@core/operations/operation";
import type { InstanceKey } from "@core/storage/key";
import { wholeBacking } from "@program/targets/control/storage";
import { Invoke, Reference, type Operand } from "../../tree/expression.js";
import type { Assign } from "../../tree/statement.js";
import { Borrow, Copy, Write } from "@core/operations/transfer";
import { isLocal, isResult, isTemporary, type Slot } from "@core/storage/slot";
import { Id } from "@base/identity/id";
import { Choose, Protect } from "@core/operations/control";
import { ClosureBuild, InterfaceBuild } from "@core/operations/build";
import { FirstStore, Replace, FailedEnd, Possible, Release, type Start, type StartId } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { appendRow, createList } from "@platform/list";
import { late, nesting, type Nesting, Site } from "@program/reads/nesting";
import { Outline } from "@program/rows/outline";
import type { Program } from "@program/rows/program";
import { Stays } from "@program/targets/control/stays";
import { project, type Projection, type Retained } from "@program/targets/control/releases";
import type { Frames } from "@program/targets/control/frames";
import type { Releasing } from "@program/targets/releasing";
import type { Shapes } from "../../layout/size.js";
import type { Layout } from "../../layout/layout.js";
import type { Alternatives } from "../../layout/view.js";

import type { Routine } from "../../tree/routine.js";
import { Prefixes } from "./prefixes.js";

export class Plan {
    readonly placement: Placement;
    readonly prefixes: Prefixes;
    readonly shapes: borrow<Shapes, layout>;
    readonly frames: borrow<Frames, layout>;
    readonly releasing: borrow<Releasing, layout>;
    readonly sourceRoot: string;
    readonly test: boolean;
    readonly nesting: Nesting;
    readonly choices: borrow<Alternatives, choices>;
    readonly program: borrow<Program, program>;
    readonly code: borrow<Verified, code>;
    readonly localCells: Set<uint32>;
    readonly outline: Outline;
    readonly projection: Projection;
    readonly failures: Map<uint32, StartId>;

    constructor(program: Program, code: Verified, layout: Layout, choices: Alternatives, routine: mut<Routine>) {
        this.shapes = layout.shapes;
        this.frames = layout.frames;
        this.releasing = layout.releasing;
        this.sourceRoot = layout.sourceRoot;
        this.test = layout.test;
        this.nesting = nesting(code, late);
        this.choices = choices;
        this.outline = new Outline(code.body);
        this.placement = new Placement(code, this.nesting, routine, this.outline, layout.shapes.selected.index);
        this.program = program;
        this.code = code;
        this.prefixes = new Prefixes(code, this.shapes, this.nesting, routine);
        this.localCells = localStorage(program, code, routine);
        this.failures = failedStarts(code);
        let kept = createList<Retained>();
        for (let i: uint32 = 0; i < code.releaseCount(); i += 1) {
            const step = code.release(new Id<Release>(i));
            if (step.plain && layout.releasing.has(step.type)) {
                appendRow<Retained>(kept, step.type);
            }
        }
        this.projection = project(program, layout.shapes.selected, routine.method, kept);
    }
}

function failedStarts(code: Verified): Map<uint32, StartId> {
    let result = new Map<uint32, StartId>();
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const at = new Id<Start>(i);
        const site = code.start(at).site;
        if (!is<FailedEnd>(site)) {
            continue;
        }
        const outcome = code.action(site.action).failure;
        const answer = code.answer(at);
        if (is<Possible>(outcome) && is<Possible>(answer) && outcome.route.same(answer.route)) {
            result.set(site.action.position, at);
        }
    }
    return move(result);
}

// The CLR carries the current failure and each Protect carries its own
// pending exception. Handler stores and explicit Error owners stay local.
function localStorage(program: Program, code: Verified, routine: mut<Routine>): Set<uint32> {
    const error = code.body.error;
    if (error !== null) {
        routine.omitted.insert(error.position);
    }
    let result = new Set<uint32>();
    let stays: Stays | null = null;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const row = code.body.row(id).operation;
        if (is<Protect>(row) && row.finalizer !== null) {
            routine.omitted.insert(row.finalizer.pending.position);
        }
        const capture = is<ClosureBuild>(row) && row.captures.count !== 0;
        const object = is<InterfaceBuild>(row) && row.access.owned();
        if (!capture && !object) {
            continue;
        }
        if (stays === null) {
            stays = new Stays(code);
        }
        if (stays.inside(program, id)) {
            result.insert(id.position);
        }
    }
    return move(result);
}

function producer(nesting: Nesting, id: OperationId): OperationId | null {
    const site = nesting.at(new Site(id, 0));
    return site !== null && site.here ? site.producer : null;
}

function firstStore(code: Verified, id: OperationId): boolean {
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = code.at(starts, i);
        if (is<Replace>(code.start(start).site)) {
            return is<FirstStore>(code.replaced(start));
        }
    }
    return false;
}

// Only a granted, single-use operand may move. Keep the identity of the
// consumer even when several branch scopes have the same source spelling.
class Placement {
    owners: Map<uint32, uint32>;
    copies: Map<uint32, PlaceId>;
    inside: Set<uint32>;
    tests: Map<uint32, OperationId>;
    homes: Map<uint32, uint32>;
    stores: Set<uint32>;

    constructor(code: Verified, nesting: Nesting, row: mut<Routine>, outline: Outline, index: DemandIndex) {
        this.owners = new Map<uint32, uint32>();
        this.copies = new Map<uint32, PlaceId>();
        this.inside = new Set<uint32>();
        this.tests = new Map<uint32, OperationId>();
        this.homes = new Map<uint32, uint32>();
        this.stores = new Set<uint32>();
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.row(id).operation;
            if (is<Call>(op) && is<Id<InstanceKey>>(index.target(row.method, id, op)) && row.outcome === null) {
                this.grants(code, nesting, id, row);
            }
            if (is<Compare | Not>(op)) {
                this.inputs(code, nesting, id, row);
            }
            if (is<Choose>(op)) {
                this.choose(code, nesting, id, row, outline);
            }
            if (is<Write>(op) && row.outcome === null) {
                this.store(code, nesting, id, row);
            }
        }
    }

    // Only the exact grant published for this single use can disappear.
    // A widened payload may have no enclosing owner of the delivered type.
    private grants(this: mut<Placement>, code: Verified, nesting: Nesting, id: OperationId, row: mut<Routine>): void {
        const uses = code.uses(id);
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const use = code.use(code.at(uses, i));
            const input = use.subject;
            if (!is<Id<Slot>>(input) || row.slots[input.position].optional.isEmpty()) {
                continue;
            }
            if (!isTemporary(code.body.slot(input)) || !code.body.slot(input).content.read()) {
                continue;
            }
            const at = nesting.at(new Site(id, use.order));
            if (at === null || !at.here || code.fails(at.producer)) {
                continue;
            }
            const source = code.body.row(at.producer).operation;
            if (!is<Borrow>(source) || !source.result.same(input)) {
                continue;
            }
            const original = wholeBacking(code, use);
            if (original === null) {
                continue;
            }
            const owner = wholeSlot(code.body, original);
            if (owner === null || row.slots[owner.position].optional.isEmpty()) {
                continue;
            }
            this.owners.set(input.position, owner.position);
            this.inside.insert(at.producer.position);
            row.omitted.insert(input.position);
        }
    }

    supply(item: mut<Assign>): void {
        if (this.owners.len() === 0 || !is<Invoke>(item.value)) {
            return;
        }
        for (let i: uint32 = 0; i < item.value.arguments.len(); i += 1) {
            const arg: borrow<Operand> = item.value.arguments[i];
            if (!is<Reference>(arg) || arg.constant) {
                continue;
            }
            const slot = this.owners.get(arg.slot);
            if (slot === null) {
                continue;
            }
            let owner = new Reference(slot);
            owner.lend = true;
            item.value.arguments[i] = move(owner);
        }
    }

    private inputs(this: mut<Placement>, code: Verified, nesting: Nesting, id: OperationId, row: mut<Routine>): void {
        const uses = code.uses(id);
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const use = code.use(code.at(uses, i));
            const at = nesting.at(new Site(id, use.order));
            if (at === null || !at.here || code.fails(at.producer)) {
                continue;
            }
            const source = code.body.row(at.producer).operation;
            if (!is<Copy>(source)) {
                continue;
            }
            const slot = whole(code.body, use.subject);
            if (slot === null || !slot.same(source.result) || !isTemporary(code.body.slot(slot))) {
                continue;
            }
            if (!row.slots[slot.position].type.scalar || !code.body.slot(slot).content.owned()) {
                continue;
            }
            this.inside.insert(at.producer.position);
            this.copies.set(slot.position, source.place);
            row.omitted.insert(slot.position);
        }
    }

    private choose(
        this: mut<Placement>,
        code: Verified,
        nesting: Nesting,
        id: OperationId,
        row: mut<Routine>,
        outline: Outline,
    ): void {
        const at = producer(nesting, id);
        if (at === null || code.fails(at)) {
            return;
        }
        const op = code.body.row(at).operation;
        if (!is<Write>(op)) {
            this.test(code, at, id, row, outline);
            return;
        }
        const slot = wholeSlot(code.body, op.place);
        if (slot === null || !isTemporary(code.body.slot(slot)) || !row.slots[slot.position].type.scalar) {
            return;
        }
        this.inside.insert(at.position);
        this.stores.insert(at.position);
        row.omitted.insert(slot.position);
        this.tests.set(id.position, at);
        const from = producer(nesting, at);
        if (from !== null) {
            this.test(code, from, id, row, outline);
        }
    }

    private test(
        this: mut<Placement>,
        code: Verified,
        at: OperationId,
        id: OperationId,
        row: mut<Routine>,
        outline: Outline,
    ): void {
        const op = code.body.row(at).operation;
        if (!is<Compare | Test | Not | Copy>(op) || code.fails(at)) {
            return;
        }
        const result = op.result;
        if (!isTemporary(code.body.slot(result)) || !row.slots[result.position].type.scalar) {
            return;
        }
        if (!this.available(code, at, id, outline)) {
            return;
        }
        this.inside.insert(at.position);
        this.tests.set(id.position, at);
        row.omitted.insert(result.position);
    }

    // A folded operand still reads its original storage. A plain
    // release may clear that storage before the choice executes.
    private available(code: Verified, at: OperationId, id: OperationId, outline: Outline): boolean {
        if (outline.spot(at).block === outline.spot(id).block) {
            return true;
        }
        const uses = code.uses(at);
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const use = code.use(code.at(uses, i));
            const slot = base(code.body, use.subject);
            if (slot === null) {
                continue;
            }
            const source = this.copies.get(slot.position);
            const root = source === null ? slot : base(code.body, source);
            if (root !== null && !outline.within(outline.scope(code.body.slot(root).scope), id)) {
                return false;
            }
        }
        return true;
    }

    private store(this: mut<Placement>, code: Verified, nesting: Nesting, id: OperationId, row: mut<Routine>): void {
        const op = code.body.row(id).operation;
        if (!is<Write>(op)) {
            return;
        }
        const source = op.value;
        if (!is<Id<Slot>>(source)) {
            return;
        }
        const destination = wholeSlot(code.body, op.place);
        if (destination === null) {
            return;
        }
        const from = code.body.slot(source);
        const into = code.body.slot(destination);
        if (!isTemporary(from) || !from.content.owned() || !into.content.owned() || !from.type.same(into.type)) {
            return;
        }
        if (!isResult(into) && (!isLocal(into) || !row.slots[destination.position].storage(into.scope.position))) {
            return;
        }
        if (!row.slots[source.position].type.storage() || !firstStore(code, id)) {
            return;
        }
        const at = producer(nesting, id);
        if (at === null) {
            return;
        }
        const value = code.body.row(at).operation;
        if (!is<Call>(value) || value.result === null || !source.same(value.result)) {
            return;
        }
        this.homes.set(at.position, destination.position);
        this.stores.insert(id.position);
        row.omitted.insert(source.position);
    }
}
