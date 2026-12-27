import { Selection, CloseRoute, Offer, ReadItem } from "../../tree/statement.js";
import { IdList } from "@base/identity/list";
import { Id } from "@base/identity/id";
import { CaptureSlot, type Slot } from "@core/storage/slot";
import { Address, Method } from "../../tree/expression.js";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { Write } from "@core/operations/transfer";
import { SharedStep, PayloadStep, EntryStep, ElementStep, TargetStep, type PlaceId } from "@core/storage/place";
import type { ReleaseStep } from "@core/bodies/release";
import { Outline } from "@program/rows/outline";
import { Flags } from "./flags.js";
import { Edge, wayClosed, wayCompleted, wayFailed, wayLeft, wayReleased } from "@core/bodies/edge";
import { ByFlag, Release } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { Await, Leave, Protect } from "@core/operations/control";
import type { Operation, OperationId, OperationRow } from "@core/operations/operation";
import { is, move, type owned, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { passage, type Passage } from "../control/finalizer.js";
import { failure, Exits, type ExitId } from "@program/targets/exits";
import { Releases } from "@program/targets/releases";
import { Collect, OnError, Attempt, Pair, Pause, Return, Assign, Branch, Destroy, Store, Initialize, Evaluate, Guarded, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Uses } from "../frame/source.js";
import { detached, keptStorage } from "../slots/space.js";
import { Frame } from "../frame/frame.js";
import { Access, place } from "../values/place.js";
import { releasedInputs } from "./release.js";

export class Ending {
    readonly frame: borrow<Frame, frame>;
    readonly lists: Releases;
    readonly exits: Exits;
    readonly outline: Outline;

    readonly flags: Flags;
    readonly native: Uint32Vector;
    readonly uses: borrow<Uses, frame>;
    readonly inputs: Uint32Vector;

    constructor(tree: mut<Tree>, code: Verified, frame: Frame, program: Program, outline: owned<Outline>) {
        this.frame = frame;
        this.uses = frame.uses;
        this.inputs = releasedInputs(program, code, frame.layout.releasing);
        const kept = keptStorage(code, frame, tree);
        const lists = new Releases(code, frame.layout.releasing, kept);
        this.flags = new Flags(code, lists, tree);
        this.outline = move(outline);
        this.exits = new Exits(code, program.types, frame.layout.releasing, lists, this.outline);
        this.lists = move(lists);
        let native = zeros(code.facts.releases.count());
        for (let i: uint32 = 0; i < code.facts.releases.count(); i += 1) {
            const step = code.facts.releases.at(new Id<ReleaseStep>(i));
            if (is<Release>(step) && !frame.layout.releasing.has(step.type)) native.replace(i, 1);
        }
        this.native = move(native);
    }

    private list(tree: mut<Tree>, program: Program, code: Verified, first: uint32, out: mut<IdList<Statement>>): boolean {
        for (let list = first; list !== 0; list = this.lists.rest(list)) {
            const id = this.lists.first(list);
            const step = code.facts.releases.at(id);
            if (is<Release>(step)) {
                const value = place(tree, this.frame, program, code, new Access(step.place, false, false));
                if (value === null) return false;
                const root = code.body.rows.places.at(step.place).root;
                let owner = value;
                if (is<Id<Slot>>(root) && (this.frame.building(root) || tree.bindings.at(this.frame.name(root)).manual || projected(code, step.place))) {
                    const address = tree.expressions.add(new Address(value, false, false));
                    const read = tree.verified(new Method(address, "read"));
                    owner = detached(tree, this.frame, code, step.place, read);
                }
                const destruction: Statement = this.lists.fails(id) ? new Attempt(owner, false) : new Destroy(owner, step.plain || this.native.at(id.position) !== 0);
                const action = tree.addStatement(destruction);
                const when = step.when;
                if (!is<ByFlag>(when)) out.append(action);
                else {
                    let body = new IdList<Statement>();
                    if (this.flags.plan.readAgain(id)) body.append(this.flags.set(tree, when.flag, false));
                    body.append(action);
                    const condition = this.flags.value(tree, when.flag);
                    const yes = tree.block(body);
                    const no = tree.block(new IdList<Statement>());
                    out.append(tree.addStatement(new Branch(condition, yes, no)));
                }
            } else {
                let left = new IdList<Statement>();
                let right = new IdList<Statement>();
                if (!this.list(tree, program, code, this.lists.of(step.first), left)) return false;
                if (!this.list(tree, program, code, this.lists.of(step.second), right)) return false;
                const condition = this.flags.value(tree, step.flag);
                const yes = tree.block(left);
                const no = tree.block(right);
                out.append(tree.addStatement(new Branch(condition, yes, no)));
            }
        }
        return true;
    }

    // A failed jump can stop at a catch before the next finalizer. The
    // return paths for outer scopes are still present in the shared plan
    // because the same jump could have reached them on success.
    private includes(code: Verified, route: Passage, exit: ExitId, handler: uint32 | null): boolean {
        const row = code.facts.exits.at(exit);
        if (!route.includes(this.outline, row.scope)) return false;
        const from = route.from;
        const target = handler === null && from !== null && route.edge.way.same(wayReleased)
            ? this.handler(code, route, this.outline.spot(from).block) : handler;
        if (target === null || target === 0 || this.exits.abandons(code.facts, exit)) return true;
        return this.handler(code, route, this.outline.scope(row.scope)) === target;
    }

    // A release that fails during a return can abandon the result. The
    // verifier supplies this list separately from the ordinary scope exit.
    private steps(tree: mut<Tree>, program: Program, code: Verified, route: Passage, out: mut<IdList<Statement>>): boolean {
        const id = route.edge.operation;
        const way = route.edge.way;
        const behind = route.from !== null && way.same(wayReleased) && is<Leave>(code.body.rows.operations.at(id).operation);
        if (route.from === null) this.flags.on(tree, id, way, out);
        for (let exit = this.exits.first(id); exit !== null; exit = this.exits.after(exit)) {
            if (!this.exits.happens(exit)) continue;
            const row = code.facts.exits.at(exit);
            const resumed = behind && row.edge.way.same(wayLeft);
            if (!resumed && (!row.edge.way.same(way) || (behind && this.exits.abandons(code.facts, exit)))) continue;
            if (!this.includes(code, route, exit, null)) continue;
            if (!this.list(tree, program, code, this.lists.of(row.releases), out)) return false;
            if (resumed && !this.list(tree, program, code, this.lists.of(this.exits.late(code.facts, exit)), out)) return false;
        }
        return true;
    }

    private canFail(code: Verified, route: Passage): boolean {
        const id = route.edge.operation;
        const way = route.edge.way;
        const behind = route.from !== null && way.same(wayReleased) && is<Leave>(code.body.rows.operations.at(id).operation);
        for (let exit = this.exits.first(id); exit !== null; exit = this.exits.after(exit)) {
            if (!this.exits.happens(exit)) continue;
            const row = code.facts.exits.at(exit);
            const resumed = behind && row.edge.way.same(wayLeft);
            if (!resumed && (!row.edge.way.same(way) || (behind && this.exits.abandons(code.facts, exit)))) continue;
            if (!this.includes(code, route, exit, null)) continue;
            if (this.lists.throws(this.lists.of(row.releases))) return true;
            if (resumed && this.lists.throws(this.lists.of(this.exits.late(code.facts, exit)))) return true;
        }
        return false;
    }

    private failedCleanup(tree: mut<Tree>, program: Program, code: Verified, route: Passage, handler: uint32 | null): Statement | null {
        const id = route.edge.operation;
        const failed = failure(code, route.edge) || route.edge.way.same(wayClosed);
        const path = failed ? route : passage(this.outline, code, new Edge(id, wayReleased), route.from);
        let extra = new IdList<Statement>();
        if (!failed && route.edge.way.same(wayLeft)) {
            for (let exit = this.exits.first(id); exit !== null; exit = this.exits.after(exit)) {
                const row = code.facts.exits.at(exit);
                // A failed break or continue can leave enclosing scopes that
                // the successful jump never crossed. Follow every failure
                // exit here, including an abandoned return value.
                if (!this.exits.matters(exit) || !row.edge.way.same(wayReleased)) continue;
                if (!this.includes(code, path, exit, handler)) continue;
                if (!this.list(tree, program, code, this.lists.of(row.releases), extra)) return null;
            }
        } else if (!failed && !this.steps(tree, program, code, path, extra)) return null;
        const target = handler !== null && handler !== 0 ? null : path.to;
        return new OnError(tree.block(extra), target === null ? null : target.position, path.number, handler);
    }

    // A jump can cross several catch boundaries before its next finalizer.
    // The destination of a failed release belongs to the scope being left.
    private handler(code: Verified, route: Passage, start: uint32): uint32 {
        let block = start;
        const target = route.to;
        while (block !== 0) {
            const id = new Id<OperationRow>(this.outline.owner(block) - 1);
            const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
            if (is<Protect>(op) && block === this.outline.inside(id)) {
                const handler = op.handler;
                if (handler !== null) return this.frame.name(handler.error).position + 1;
            }
            if (target !== null && target.same(id)) break;
            block = this.outline.spot(id).block;
        }
        return 0;
    }

    private leaving(tree: mut<Tree>, program: Program, code: Verified, route: Passage): IdList<Statement> | null {
        const id = route.edge.operation;
        let out = new IdList<Statement>();
        if (route.from === null) this.flags.on(tree, id, wayLeft, out);
        let current: uint32 = 0;
        let pending = false;
        for (let exit = this.exits.first(id); exit !== null; exit = this.exits.after(exit)) {
            if (!this.exits.matters(exit)) continue;
            const row = code.facts.exits.at(exit);
            if (!row.edge.way.same(wayLeft) || !route.includes(this.outline, row.scope)) continue;
            const handler = this.handler(code, route, this.outline.scope(row.scope));
            if (pending && current !== handler) {
                const error = this.failedCleanup(tree, program, code, route, current);
                if (error === null) return null;
                out.append(tree.addStatement(error));
                pending = false;
            }
            current = handler;
            const list = this.lists.of(row.releases);
            if (!pending && this.lists.throws(list)) {
                out.append(tree.addStatement(new Collect(false)));
                pending = true;
            }
            if (!this.list(tree, program, code, list, out)) return null;
        }
        if (pending) {
            const error = this.failedCleanup(tree, program, code, route, current);
            if (error === null) return null;
            out.append(tree.addStatement(error));
        }
        return move(out);
    }

    edge(tree: mut<Tree>, program: Program, code: Verified, route: Passage): IdList<Statement> | null {
        let out = new IdList<Statement>();
        const throws = this.canFail(code, route);
        if (throws && route.edge.way.same(wayLeft) && !failure(code, route.edge)) return this.leaving(tree, program, code, route);
        if (throws) out.append(tree.addStatement(new Collect(route.edge.way.same(wayClosed))));
        if (!this.steps(tree, program, code, route, out)) return null;
        if (throws) {
            const error = this.failedCleanup(tree, program, code, route, null);
            if (error === null) return null;
            out.append(tree.addStatement(error));
        }
        return move(out);
    }

    needed(id: OperationId): boolean {
        return this.exits.first(id) !== null || this.flags.plan.changes(id) !== 0;
    }

    // A replacement releases its displaced value before storing. A jump runs
    // its scope exits before leaving. A failed call takes only its error edge.
    closeRoute(tree: mut<Tree>, program: Program, code: Verified, route: Passage, conditional: boolean): CloseRoute | null {
        let actions = new IdList<Statement>();
        if (!this.steps(tree, program, code, route, actions)) return null;
        const target = route.to;
        const source = route.from;
        return new CloseRoute(tree.block(actions), target === null ? null : target.position, route.number, source === null ? null : source.position, conditional);
    }

    private closing(tree: mut<Tree>, program: Program, code: Verified, id: OperationId, offer: boolean): CloseRoute | null {
        const route = passage(this.outline, code, new Edge(id, wayClosed), null);
        return this.closeRoute(tree, program, code, route, !offer);
    }

    write(tree: mut<Tree>, program: Program, code: Verified, id: OperationId, statement: Statement | null): Statement | null {
        const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
        const leaves = is<Leave>(op);
        const previous = this.lists.of(code.facts.operations.at(id).previous);
        const closing = is<Offer>(statement);
        const shortening = this.exits.shortensThrows(id);
        const fallible = closing || shortening || code.facts.operations.at(id).fails && (is<Selection>(statement) || is<ReadItem>(statement) || is<Assign>(statement) || is<Pair>(statement) || is<Evaluate>(statement));
        const suspends = closing || is<Await>(op) || (is<ReadItem>(statement) && statement.mode === "async");
        if (previous === 0 && !this.needed(id) && !fallible && !leaves && !suspends) return statement;
        let before = new IdList<Statement>();
        const replacing = this.exits.replacedThrows(id);
        if (replacing) before.append(tree.addStatement(new Collect(false)));
        if (!this.list(tree, program, code, previous, before)) return null;
        const route = passage(this.outline, code, new Edge(id, leaves ? wayLeft : wayCompleted), null);
        let ends = this.edge(tree, program, code, route);
        if (ends === null) return null;
        if (replacing) {
            const error = this.failedCleanup(tree, program, code, route, null);
            if (error === null) return null;
            let tail = new IdList<Statement>();
            tail.append(tree.addStatement(error));
            for (let i: uint32 = 0; i < ends.count(); i += 1) tail.append(ends.at(i));
            ends = move(tail);
        }
        let failed = new IdList<Statement>();
        if (suspends) {
            const close = this.closing(tree, program, code, id, closing);
            if (close === null) return null;
            failed.append(tree.addStatement(close));
        }
        if (fallible && !closing) {
            const failure = passage(this.outline, code, new Edge(id, shortening ? wayReleased : wayFailed), null);
            const errors = this.edge(tree, program, code, failure);
            if (errors === null) return null;
            for (let i: uint32 = 0; i < errors.count(); i += 1) failed.append(errors.at(i));
            const handler = failure.to;
            if (handler !== null) failed.append(tree.addStatement(new Pause(handler.position, failure.number, true, null, null)));
        }
        if (failed.count() !== 0 && !closing && !is<Selection>(statement) && !is<ReadItem>(statement) && !is<Assign>(statement) && !is<Pair>(statement) && !is<Evaluate>(statement)) return null;
        if (leaves) for (let i: uint32 = 0; i < ends.count(); i += 1) before.append(ends.at(i));
        const first = tree.block(before);
        const last = leaves ? null : tree.block(ends);
        const error = tree.block(failed);
        const target = route.to;
        if (leaves && target !== null) {
            const thrown = is<Return>(statement) && statement.failure ? statement.value : null;
            const pause = new Pause(target.position, route.number, thrown !== null, null, thrown);
            return new Guarded(first, tree.addStatement(pause), last, error, false);
        }
        const action = this.action(tree, code, id, previous, statement);
        return new Guarded(first, action, last, error, fallible);
    }

    private action(tree: mut<Tree>, code: Verified, id: OperationId, previous: uint32, statement: Statement | null): Id<Statement> | null {
        if (statement === null) return null;
        if (previous !== 0 && is<Store>(statement)) {
            const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
            if (is<Write>(op)) {
                const root = code.body.rows.places.at(op.place).root;
                if (projected(code, op.place) || (is<Id<Slot>>(root) && tree.bindings.at(this.frame.name(root)).manual)) {
                    return tree.addStatement(new Initialize(statement.place, statement.value));
                }
            }
        }
        return tree.addStatement(statement);
    }
}

function projected(code: Verified, place: PlaceId): boolean {
    const root = code.body.rows.places.at(place).root;
    if (is<Id<Slot>>(root) && is<CaptureSlot>(code.body.rows.slots.at(root).role)) return true;
    const steps = code.body.rows.places.at(place).steps;
    for (let i: uint32 = 0; i < steps.count; i += 1) {
        const step = code.body.rows.steps.at(code.body.rows.pool.at(steps, i));
        if (is<SharedStep>(step) || is<PayloadStep>(step) || is<TargetStep>(step) || is<EntryStep>(step) || is<ElementStep>(step)) return true;
    }
    return false;
}
