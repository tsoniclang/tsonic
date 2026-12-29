import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body } from "@core/bodies/body";
import { wholeSlot } from "@core/bodies/fillers";
import { Widen } from "@core/operations/build";
import { Call } from "@core/operations/call";
import { Test } from "@core/operations/compute";
import { Advance, BreakExit, ContinueExit, Element, Leave, Loop, Protect } from "@core/operations/control";
import { Edge, wayClosed, wayLeft } from "@core/bodies/edge";
import type { Outline } from "@program/rows/outline";
import type { Constant } from "@core/storage/constant";
import type { Operation, OperationId, OperationRow } from "@core/operations/operation";
import { ArmStep, type Place, type PlaceId } from "@core/storage/place";
import {
    type Action,
    type ActionId,
    Always,
    EndRemaining,
    Lose,
    RunEnd,
    type ScopeExit,
    Select,
    type Work,
    Possible,
    type Start,
} from "@core/bodies/release";
import { isTemporary, type Slot, type SlotId } from "@core/storage/slot";
import { Move, Write } from "@core/operations/transfer";
import { Value } from "@core/bodies/ways";
import { appendRow, createList, type List } from "@platform/list";
import type { Retained } from "@program/targets/control/releases";
import type { Verified } from "@core/bodies/verified";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Source } from "../frame/source.js";
import type { Releasing } from "../../layout/release.js";

// An outer jump leaves each scope between an intervening loop and its target.
// Keep the outermost such scope per loop. Block numbers grow towards the inside.
function crossing(rows: Body, outline: Outline, exit: ScopeExit, edge: Edge, scopes: mut<Uint32Vector>): boolean {
    const leave = rows.row(edge.operation).operation;
    if (!is<Leave>(leave)) {
        return false;
    }
    const jump = leave.exit;
    const target = is<BreakExit>(jump) ? jump.loop : is<ContinueExit>(jump) ? jump.loop : null;
    if (target === null) {
        return false;
    }
    const scope = outline.scope(exit.scope);
    let block = outline.spot(edge.operation).block;
    let crossed = false;
    while (block !== 0 && block !== scope) {
        const owner = new Id<OperationRow>(outline.owner(block) - 1);
        const operation = rows.row(owner).operation;
        if (is<Loop>(operation)) {
            if (operation.mark.same(target)) {
                break;
            }
            const previous = scopes.at(operation.mark.position);
            if (previous === 0 || scope + 1 < previous) {
                scopes.replace(operation.mark.position, scope + 1);
            }
            crossed = true;
        }
        block = outline.spot(owner).block;
    }
    return crossed;
}

// The slots in a `Space`: Mojo cannot follow whether the owner in them is there. The releases of the plan apply to all that they
// contain, also to values that Mojo releases by itself elsewhere.
export class Spaces {
    // 1 needs a cell. 2 needs raw storage because a whole-value
    // destructor cannot run on the remaining parts.
    private marks: Uint32Vector;

    constructor(source: Source, outline: Outline) {
        const code: borrow<Verified> = source.code;
        const object = source.object;
        this.marks = zeros(code.body.slotCount());
        let endless = false;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.row(id).operation;
            if (is<Call>(operation) && !code.completes(id)) {
                endless = true;
            }
            if (is<Advance>(operation) && is<Element>(operation.item)) {
                this.traversal(source, operation.source);
            }
            if (is<Test>(operation)) {
                this.tested(source, operation.place);
            }
            if (is<Move>(operation)) {
                this.part(code.body, operation.place);
            }
            this.absence(source, operation);
        }
        this.exits(source, outline);
        if (endless) {
            this.planned(source);
        }
        if (code.body.loopCount() > 1) {
            this.jumps(code, outline);
        }
        // Mojo follows the fields of out self except when a release depends on a flag or an order of arrival.
        if (object !== null) {
            this.marks.replace(object.position, 0);
        }
        for (let position: uint32 = 0; position < code.actionCount(); position += 1) {
            this.release(code, source.layout.releasing, code.action(new Id<Action>(position)).work, object);
        }
    }

    // §34.11. A loop over a call result keeps a loan. A handler
    // can empty the temporary behind it on the way out of the loop.
    private traversal(this: mut<Spaces>, source: Source, slot: SlotId): void {
        const loan = source.fillers.lent(slot);
        const owner = loan === null ? slot : wholeSlot(source.code.body, loan.place);
        if (owner === null) {
            return;
        }
        const row = source.slot(owner);
        if (
            row.content.owned() &&
            (loan === null || isTemporary(row)) &&
            source.layout.releasing.requiresPlan(row.type)
        ) {
            this.requireCell(owner);
        }
    }

    // A return or close can consume an outer owner inside a native try. If its end
    // fails the handler is bypassed. Mojo cannot connect the bypass flag
    // with the vacancy on this path into the native catch.
    private exits(this: mut<Spaces>, source: Source, outline: Outline): void {
        const code: borrow<Verified> = source.code;
        for (let i: uint32 = 0; i < code.exitCount(); i += 1) {
            const exit = code.exit(new Id<ScopeExit>(i));
            if (exit.first === null) {
                continue;
            }
            const start = code.start(exit.start);
            const site = start.site;
            if (!is<Edge>(site)) {
                continue;
            }
            const leaves =
                site.way.same(wayLeft) || (source.running && (site.way.same(wayClosed) || start.closing !== null));
            if (!leaves && !source.visits) {
                continue;
            }
            let block = outline.spot(site.operation).block;
            const scope = outline.scope(exit.scope);
            while (block !== 0 && block !== scope) {
                const owner = new Id<OperationRow>(outline.owner(block) - 1);
                const operation = code.body.row(owner).operation;
                // In a visitor the route that empties the owner and the test
                // that leaves the caller are separate native branches.
                if (is<Loop>(operation) && source.layout.frames.walk(source.body, owner, source.running)) {
                    this.interval(code, exit.first, exit.after);
                    break;
                }
                if (leaves && is<Protect>(operation) && operation.handler !== null && block === outline.inside(owner)) {
                    this.bypassed(code, exit);
                    if (!source.visits) {
                        break;
                    }
                }
                block = outline.spot(owner).block;
            }
        }
    }

    private bypassed(this: mut<Spaces>, code: Verified, exit: ScopeExit): void {
        let current = exit.first;
        const after = exit.after;
        while (current !== null && (after === null || !current.same(after))) {
            const action = code.action(current);
            if (is<Possible>(action.failure)) {
                this.interval(code, exit.first, after);
                return;
            }
            current = action.then;
        }
    }

    // A move can empty the owner before the jump, leaving no release for it on the edge.
    private jumps(this: mut<Spaces>, code: Verified, outline: Outline): void {
        let scopes = zeros(code.body.loopCount());
        let crossed = false;
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            const start = new Id<Start>(i);
            const edge = code.start(start).site;
            if (!is<Edge>(edge) || !edge.way.same(wayLeft) || !is<Possible>(code.answer(start))) {
                continue;
            }
            const exits = code.exits(start);
            for (let j: uint32 = 0; j < exits.count; j += 1) {
                const exit = code.exit(code.at(exits, j));
                if (!crossing(code.body, outline, exit, edge, scopes)) {
                    continue;
                }
                crossed = true;
                this.interval(code, exit.first, exit.after);
            }
        }
        if (!crossed) {
            return;
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.row(id).operation;
            const place = is<Move>(operation) ? operation.place : is<Write>(operation) ? operation.place : null;
            if (place !== null) {
                this.transfer(code.body, outline, scopes, id, place);
            }
        }
    }

    private transfer(
        this: mut<Spaces>,
        rows: Body,
        outline: Outline,
        scopes: Uint32Vector,
        id: OperationId,
        place: PlaceId,
    ): void {
        const root = rows.place(place).root;
        if (!is<Id<Slot>>(root) || !rows.slot(root).content.owned()) {
            return;
        }
        const scope = outline.scope(rows.slot(root).scope);
        let block = outline.spot(id).block;
        while (block !== 0 && block !== scope) {
            const owner = new Id<OperationRow>(outline.owner(block) - 1);
            const operation = rows.row(owner).operation;
            if (is<Loop>(operation)) {
                const outer = scopes.at(operation.mark.position);
                if (outer !== 0 && outer <= scope + 1) {
                    return this.requireCell(root);
                }
            }
            block = outline.spot(owner).block;
        }
    }

    // Where a question says that no arm with a release is there, the plan has no release, but Mojo wants one of a variable.
    private tested(this: mut<Spaces>, source: Source, id: PlaceId): void {
        const rows: borrow<Body> = source.code.body;
        const place = rows.place(id);
        if (place.steps.count === 0 && source.manual(place.type)) {
            this.mark(rows, id);
        }
    }

    // The plan has no release for `null` in a union with owners, but Mojo wants one of a variable.
    private absence(this: mut<Spaces>, source: Source, operation: Operation): void {
        const rows: borrow<Body> = source.code.body;
        const nothing = is<Widen>(operation) && is<Id<Constant>>(operation.value);
        if (nothing && is<Widen>(operation) && source.manual(operation.to)) {
            this.requireCell(operation.result);
        }
        if (!is<Write>(operation) || rows.place(operation.place).steps.count !== 0) {
            return;
        }
        const value = operation.value;
        if (is<Id<Slot>>(value) ? this.has(value) : source.manual(rows.place(operation.place).type)) {
            this.mark(rows, operation.place);
        }
    }

    // Mojo wants to see the release of an owner also before a call that never ends.
    private planned(this: mut<Spaces>, source: Source): void {
        const code: borrow<Verified> = source.code;
        for (let position: uint32 = 0; position < code.body.slotCount(); position += 1) {
            const row = code.body.slot(new Id<Slot>(position));
            if (row.content.owned() && source.manual(row.type)) {
                this.requireCell(new Id<Slot>(position));
            }
        }
    }

    // An owner that is there only on some ways, or one of which only parts are left.
    private release(this: mut<Spaces>, code: Verified, releasing: Releasing, work: Work, object: SlotId | null): void {
        if (is<Select>(work)) {
            this.interval(code, work.yes, null);
            this.interval(code, work.no, null);
        }
        if (is<EndRemaining>(work)) {
            this.marks.replace(code.remaining(work.parts).source.position, 2);
        }
        if (!is<RunEnd>(work)) {
            return;
        }
        const step = code.release(work.step);
        const place = code.body.place(step.place);
        const conditional = !is<Always>(step.when);
        const root = place.root;
        if (!conditional && (place.steps.count === 0 || (object !== null && is<Id<Slot>>(root) && root.same(object)))) {
            return;
        }
        if (conditional && step.plain && !releasing.has(step.type)) {
            return;
        }
        this.mark(code.body, step.place);
    }

    // The two branches of Select end before their common continuation. Each Select is visited in id order.
    private interval(this: mut<Spaces>, code: Verified, first: ActionId | null, after: ActionId | null): void {
        let next = first;
        while (next !== null && (after === null || !next.same(after))) {
            const action = code.action(next);
            const work = action.work;
            if (is<RunEnd>(work)) {
                this.mark(code.body, code.release(work.step).place);
            }
            if (is<Lose>(work)) {
                const result = work.result;
                if (is<Value>(result) && result.mode.owned()) {
                    this.requireCell(result.slot);
                }
            }
            next = action.then;
        }
    }

    // A part that is moved out. Mojo wants the whole of a variable back before it ends. A union is empty as a whole after its arm was
    // moved out.
    private part(this: mut<Spaces>, rows: Body, id: PlaceId): void {
        const place = rows.place(id);
        if (place.steps.count === 0 || (place.steps.count === 1 && isArm(rows, place))) {
            return;
        }
        const root = place.root;
        if (is<Id<Slot>>(root) && rows.slot(root).content.owned()) {
            this.marks.replace(root.position, 2);
        }
    }

    private requireCell(this: mut<Spaces>, slot: Id<Slot>): void {
        if (!this.has(slot)) {
            this.marks.replace(slot.position, 1);
        }
    }

    private mark(this: mut<Spaces>, rows: Body, id: PlaceId): void {
        const root = rows.place(id).root;
        if (is<Id<Slot>>(root) && rows.slot(root).content.owned()) {
            this.requireCell(root);
        }
    }

    // Give project the action identities requiring physical storage work, including a lost result.
    kept(code: Verified, releasing: Releasing): List<Retained> {
        let kept = createList<Retained>();
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            const id = new Id<Action>(i);
            const work = code.action(id).work;
            if (is<RunEnd>(work)) {
                const step = code.release(work.step);
                if (this.manual(code.body, step.place, releasing)) {
                    appendRow<Retained>(kept, id);
                }
            } else if (is<EndRemaining>(work)) {
                const source = code.remaining(work.parts).source;
                if (this.has(source) || releasing.has(code.body.slot(source).type)) {
                    appendRow<Retained>(kept, id);
                }
            } else if (is<Lose>(work)) {
                const result = work.result;
                if (is<Value>(result) && result.mode.owned() && (this.has(result.slot) || releasing.has(result.type))) {
                    appendRow<Retained>(kept, id);
                }
            }
        }
        return move(kept);
    }

    partial(slot: Id<Slot>): boolean {
        return this.marks.at(slot.position) === 2;
    }
    has(slot: Id<Slot>): boolean {
        return this.marks.at(slot.position) !== 0;
    }

    // Request storage work here. The shared projection also retains language ends.
    private manual(rows: Body, place: PlaceId, releasing: Releasing): boolean {
        const old = rows.place(place);
        const root = old.root;
        return releasing.has(old.type) || (is<Id<Slot>>(root) && this.has(root));
    }
}

function isArm(rows: Body, place: Place): boolean {
    return is<ArmStep>(rows.step(rows.at(place.steps, place.steps.count - 1)));
}
