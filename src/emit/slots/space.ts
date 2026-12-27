import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { BodyRows } from "@core/bodies/body";
import { Widen } from "@core/operations/build";
import { Call } from "@core/operations/call";
import { Test } from "@core/operations/compute";
import { BreakExit, ContinueExit, Leave, Loop } from "@core/operations/control";
import { wayLeft } from "@core/bodies/edge";
import type { Outline } from "@program/rows/outline";
import type { Constant } from "@core/storage/constant";
import type { Operation, OperationId, OperationRow } from "@core/operations/operation";
import { ArmStep, type Place, type PlaceId } from "@core/storage/place";
import { ByFlag, Either, type ReleaseList, type ReleaseListId, type ReleaseStep, type ScopeExit } from "@core/bodies/release";
import type { Slot, SlotId } from "@core/storage/slot";
import { Move, Write } from "@core/operations/transfer";
import type { Verified } from "@core/bodies/verified";
import { is, move, type mut, type uint32 } from "@platform/core";
import type { Releasing } from "../../layout/release.js";

// An outer jump leaves each scope between an intervening loop and its target.
// Keep the outermost such scope per loop. Block numbers grow towards the inside.
function crossing(rows: BodyRows, outline: Outline, exit: ScopeExit, scopes: mut<Uint32Vector>): boolean {
    if (!exit.edge.way.same(wayLeft)) return false;
    const leave = rows.operations.at(exit.edge.operation).operation;
    if (!is<Leave>(leave)) return false;
    const jump = leave.exit;
    const target = is<BreakExit>(jump) ? jump.loop : is<ContinueExit>(jump) ? jump.loop : null;
    if (target === null) return false;
    const scope = outline.scope(exit.scope);
    let block = outline.spot(exit.edge.operation).block;
    let crossed = false;
    while (block !== 0 && block !== scope) {
        const owner = new Id<OperationRow>(outline.owner(block) - 1);
        const operation = rows.operations.at(owner).operation;
        if (is<Loop>(operation)) {
            if (operation.mark.same(target)) break;
            const previous = scopes.at(operation.mark.position);
            if (previous === 0 || scope + 1 < previous) scopes.replace(operation.mark.position, scope + 1);
            crossed = true;
        }
        block = outline.spot(owner).block;
    }
    return crossed;
}

// The slots in a `Space`: Mojo cannot follow whether the owner in them is there. The releases of the plan apply to all that they
// contain, also to values that Mojo releases by itself elsewhere.
export class Spaces {
    private marks: Uint32Vector;

    constructor(code: Verified, releasing: Releasing, object: SlotId | null, outline: Outline) {
        this.marks = zeros(code.body.rows.slots.count());
        let endless = false;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const facts = code.facts.operations.at(id);
            const operation = code.body.rows.operations.at(id).operation;
            if (is<Call>(operation) && !facts.completes) endless = true;
            if (is<Test>(operation)) this.tested(code.body.rows, releasing, operation.place);
            if (is<Move>(operation)) this.part(code.body.rows, operation.place);
            this.absence(code.body.rows, releasing, operation);
        }
        if (endless) this.planned(code, releasing);
        if (code.body.rows.loops.count() > 1) this.jumps(code, outline);
        // Mojo follows the fields of out self except when a release depends on a flag or an order of arrival.
        if (object !== null) this.marks.replace(object.position, 0);
        for (let position: uint32 = 0; position < code.facts.releases.count(); position += 1) {
            this.release(code, releasing, new Id<ReleaseStep>(position), object);
        }
    }

    // A move can empty the owner before the jump, leaving no release for it on the edge.
    private jumps(this: mut<Spaces>, code: Verified, outline: Outline): void {
        let scopes = zeros(code.body.rows.loops.count());
        let crossed = false;
        for (let position: uint32 = 0; position < code.facts.exits.count(); position += 1) {
            const exit = code.facts.exits.at(new Id<ScopeExit>(position));
            if (!crossing(code.body.rows, outline, exit, scopes)) continue;
            crossed = true;
            this.list(code, exit.releases);
        }
        if (!crossed) return;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.rows.operations.at(id).operation;
            const place = is<Move>(operation) ? operation.place : is<Write>(operation) ? operation.place : null;
            if (place !== null) this.transfer(code.body.rows, outline, scopes, id, place);
        }
    }

    private transfer(this: mut<Spaces>, rows: BodyRows, outline: Outline, scopes: Uint32Vector, id: OperationId, place: PlaceId): void {
        const root = rows.places.at(place).root;
        if (!is<Id<Slot>>(root) || !rows.slots.at(root).content.owned()) return;
        const scope = outline.scope(rows.slots.at(root).scope);
        let block = outline.spot(id).block;
        while (block !== 0 && block !== scope) {
            const owner = new Id<OperationRow>(outline.owner(block) - 1);
            const operation = rows.operations.at(owner).operation;
            if (is<Loop>(operation)) {
                const outer = scopes.at(operation.mark.position);
                if (outer !== 0 && outer <= scope + 1) return this.marks.replace(root.position, 1);
            }
            block = outline.spot(owner).block;
        }
    }

    // Where a question says that no arm with a release is there, the plan has no release, but Mojo wants one of a variable.
    private tested(this: mut<Spaces>, rows: BodyRows, releasing: Releasing, id: PlaceId): void {
        const place = rows.places.at(id);
        if (place.steps.count === 0 && releasing.has(place.type)) this.mark(rows, id);
    }

    // The plan has no release for `null` in a union with owners, but Mojo wants one of a variable.
    private absence(this: mut<Spaces>, rows: BodyRows, releasing: Releasing, operation: Operation): void {
        const nothing = is<Widen>(operation) && is<Id<Constant>>(operation.value);
        if (nothing && is<Widen>(operation) && releasing.has(operation.to)) this.marks.replace(operation.result.position, 1);
        if (!is<Write>(operation) || rows.places.at(operation.place).steps.count !== 0) return;
        const value = operation.value;
        if (is<Id<Slot>>(value) ? this.has(value) : releasing.has(rows.places.at(operation.place).type)) this.mark(rows, operation.place);
    }

    // Mojo wants to see the release of an owner also before a call that never ends.
    private planned(this: mut<Spaces>, code: Verified, releasing: Releasing): void {
        for (let position: uint32 = 0; position < code.body.rows.slots.count(); position += 1) {
            const row = code.body.rows.slots.at(new Id<Slot>(position));
            if (row.content.owned() && releasing.has(row.type)) this.marks.replace(position, 1);
        }
    }

    // An owner that is there only on some ways, or one of which only parts are left.
    private release(this: mut<Spaces>, code: Verified, releasing: Releasing, id: Id<ReleaseStep>, object: SlotId | null): void {
        const step = code.facts.releases.at(id);
        if (is<Either>(step)) {
            this.list(code, step.first);
            this.list(code, step.second);
            return;
        }
        const place = code.body.rows.places.at(step.place);
        const conditional = is<ByFlag>(step.when);
        const root = place.root;
        if (!conditional && (place.steps.count === 0 || (object !== null && is<Id<Slot>>(root) && root.same(object)))) return;
        if (conditional && step.plain && !releasing.has(step.type)) return;
        this.mark(code.body.rows, step.place);
    }

    private list(this: mut<Spaces>, code: Verified, first: ReleaseListId | null): void {
        let next = first;
        while (next !== null) {
            const row: ReleaseList = code.facts.lists.at(next);
            const step = code.facts.releases.at(row.step);
            if (!is<Either>(step)) this.mark(code.body.rows, step.place);
            next = row.rest;
        }
    }

    // A part that is moved out. Mojo wants the whole of a variable back before it ends. A union is empty as a whole after its arm was
    // moved out.
    private part(this: mut<Spaces>, rows: BodyRows, id: PlaceId): void {
        const place = rows.places.at(id);
        if (place.steps.count === 0 || (place.steps.count === 1 && isArm(rows, place))) return;
        this.mark(rows, id);
    }

    private mark(this: mut<Spaces>, rows: BodyRows, id: PlaceId): void {
        const root = rows.places.at(id).root;
        if (is<Id<Slot>>(root) && rows.slots.at(root).content.owned()) this.marks.replace(root.position, 1);
    }

    // By step of the releases: one if the output writes it though the program has nothing to do there. Its storage is a `Space`, which
    // it empties, or the type has a planned release without a hook, such as one that contains itself.
    kept(code: Verified, releasing: Releasing): Uint32Vector {
        let marks = zeros(code.facts.releases.count());
        for (let position: uint32 = 0; position < marks.count(); position += 1) {
            const step = code.facts.releases.at(new Id<ReleaseStep>(position));
            if (!is<Either>(step) && (this.owns(code.body.rows, step.place) || releasing.has(step.type))) marks.replace(position, 1);
        }
        return move(marks);
    }

    has(slot: Id<Slot>): boolean { return this.marks.at(slot.position) !== 0; }

    // Whether the place belongs to a slot in a `Space`.
    private owns(rows: BodyRows, place: PlaceId): boolean {
        const root = rows.places.at(place).root;
        return is<Id<Slot>>(root) && this.has(root);
    }
}

function isArm(rows: BodyRows, place: Place): boolean {
    return is<ArmStep>(rows.steps.at(rows.pool.at(place.steps, place.steps.count - 1)));
}
