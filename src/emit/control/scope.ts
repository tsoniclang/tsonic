import type { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Leave } from "@core/operations/control";
import { Edge, type EdgeWay, wayClosed, wayCompleted, wayFailed, wayLeft, wayReleased } from "@core/bodies/edge";
import type { ScopeId } from "@core/storage/marks";
import type { OperationId } from "@core/operations/operation";
import type { ScopeExit } from "@core/bodies/release";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import { type ExitId, failure } from "@program/targets/exits";
import { runtimeFailure } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { intrinsicOptional, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual } from "../../tree/operator.js";
import { Assign, If, type Statement } from "../../tree/statement.js";
import { binary, type ExpressionId, integer, reference } from "../frame/expression.js";
import { Finalizers, Guard, guarded } from "./finalizer.js";
import { Flags } from "../releases/flags.js";
import type { Frame } from "../frame/frame.js";
import { Attempts, guard, Signatures } from "../releases/handler.js";
import type { Plan } from "../slots/plan.js";
import { Lists, releaseList, releaseLists } from "../releases/release.js";
import type { Source } from "../frame/source.js";
import { typeOf1 } from "../types/typing.js";

function include(frame: mut<Frame>, statements: IdList<Statement>): void {
    for (let position: uint32 = 0; position < statements.count(); position += 1) frame.include(statements.at(position));
}

// Writes what each scope releases on each way out of it. Every way has its own list in the text, because Mojo checks for each of
// them that every owner is released once.
export class Scopes {
    private readonly source: borrow<Source, source>;
    private readonly plan: borrow<Plan, plan>;
    flags: Flags;
    private signatures: Signatures;
    private attempts: Attempts;
    finalizers: Finalizers;

    constructor(source: Source, plan: Plan) {
        this.source = source;
        this.plan = plan;
        this.flags = new Flags(source, plan.releases);
        this.signatures = new Signatures();
        this.attempts = new Attempts();
        this.finalizers = new Finalizers();
    }

    private exit(id: ExitId): ScopeExit { return this.source.code.facts.exits.at(id); }

    // Whether the way ends in this scope before the next finalizer runs.
    private within(scope: ScopeId, guard: Guard | null): boolean {
        return guard === null || guarded(this.plan.outline, guard.protect, scope);
    }

    // The lists on this way out of the operation up to the next finalizer: from the operation on, or behind the finalizer of `after`.
    private segment(operation: OperationId, way: EdgeWay, after: OperationId | null, guard: Guard | null, resuming: boolean): Uint32Vector {
        let lists = new Uint32Vector(0xffff_ffff);
        let next = this.plan.exits.first(operation);
        while (next !== null) {
            const id: ExitId = next;
            next = this.plan.exits.after(id);
            const exit = this.exit(id);
            if (!this.within(exit.scope, guard) || !this.plan.exits.happens(id)) continue;
            if (after !== null && guarded(this.plan.outline, after, exit.scope)) continue;
            if (resuming) this.behind(lists, operation, way, id);
            else this.add(lists, exit, way);
        }
        return move(lists);
    }

    private add(lists: mut<Uint32Vector>, exit: ScopeExit, way: EdgeWay): void {
        const list = this.plan.releases.of(exit.releases);
        if (list !== 0 && exit.edge.way.same(way)) lists.append(list);
    }

    // What a scope behind the finalizer releases. If a release before the finalizer has failed on a way out, that is the list of this way
    // and then the result that nobody gets.
    private behind(lists: mut<Uint32Vector>, operation: OperationId, way: EdgeWay, id: ExitId): void {
        const exit = this.exit(id);
        if (!way.same(wayReleased) || !is<Leave>(this.source.code.body.rows.operations.at(operation).operation)) return this.add(lists, exit, way);
        if (!exit.edge.way.same(wayLeft)) {
            // A failed jump leaves scopes outside its original destination too.
            if (!this.plan.exits.abandons(this.source.code.facts, id)) this.add(lists, exit, wayReleased);
            return;
        }
        this.add(lists, exit, wayLeft);
        const late = this.plan.exits.late(this.source.code.facts, id);
        const list = this.plan.releases.of(late);
        if (late !== null && list !== 0) lists.append(list);
    }

    // The number of all that is released behind the finalizer of this `try`.
    private rest(this: mut<Scopes>, operation: OperationId, way: EdgeWay, protect: OperationId): uint32 {
        let lists = new Uint32Vector(0xffff_ffff);
        let next = this.plan.exits.first(operation);
        while (next !== null) {
            const id: ExitId = next;
            next = this.plan.exits.after(id);
            const exit = this.exit(id);
            if (guarded(this.plan.outline, protect, exit.scope) || !this.plan.exits.happens(id)) continue;
            this.behind(lists, operation, way, id);
        }
        const number = this.numbered(lists);
        return number;
    }

    private numbered(this: mut<Scopes>, lists: Uint32Vector): uint32 {
        let result: uint32 = 0;
        for (let position = lists.count(); position > 0; position -= 1) result = this.signatures.before(lists.at(position - 1), result);
        return result;
    }

    // Whether the way can be taken with the types of this program.
    private arises(edge: Edge): boolean {
        if (edge.way.same(wayFailed)) return this.source.fails(edge.operation);
        if (!edge.way.same(wayReleased)) return true;
        let next = this.plan.exits.first(edge.operation);
        while (next !== null) {
            const id: ExitId = next;
            next = this.plan.exits.after(id);
            if (this.exit(id).edge.way.same(wayReleased) && this.plan.exits.happens(id)) return true;
        }
        return false;
    }

    // The body of a `try` with a finalizer begins. `depth` is the number of open loops, `ends` whether the finalizer ends, and `lasting`
    // whether the variables have to be there after a point.
    open(this: mut<Scopes>, frame: mut<Frame>, protect: OperationId, depth: uint32, ends: boolean, lasting: boolean): Guard {
        const rows = this.source.code.facts.operations.at(protect).continuations;
        let kinds: uint32 = 0;
        let known: uint32 = 0;
        let first: Edge | null = null;
        for (let position: uint32 = 0; position < rows.count; position += 1) {
            const edge = this.source.code.facts.continuations.at(this.source.code.facts.pool.at(rows, position)).edge;
            if ((!failure(this.source.code, edge) && !edge.way.same(wayClosed)) || !this.arises(edge)) continue;
            const key = this.rest(edge.operation, edge.way, protect);
            if (first === null) {
                first = edge;
                known = key;
                kinds = 1;
            } else if (key !== known) {
                kinds = 2;
                break;
            }
        }
        if (kinds === 1 && first !== null) this.finalizers.same(protect, first, known);
        const way = ends ? wayVariable(frame, lasting) : null;
        const guard = new Guard(protect, depth, kinds, way, ends && kinds !== 0 ? errorVariable(frame, lasting) : null);
        this.finalizers.open(guard);
        return guard;
    }

    // The number of an error for the finalizer around it, or zero if it needs none.
    private mark(this: mut<Scopes>, operation: OperationId, way: EdgeWay, guard: Guard | null): uint32 {
        if (guard === null || guard.kinds < 2 || guard.way === null) return 0;
        const key = this.rest(operation, way, guard.protect);
        return key === 0 ? 0 : this.finalizers.number(this.source.code.body, guard, new Edge(operation, way), key, true);
    }

    // way = 2
    private marked(frame: mut<Frame>, number: uint32, guard: Guard | null): Statement | null {
        if (guard === null) throw new Error("A numbered exit needs an enclosing finalizer");
        const way = guard.way;
        return way === null ? null : new Assign(way, integer(frame.link.tree, number));
    }

    private store(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId, way: EdgeWay, guard: Guard | null): void {
        if (guard === null || guard.kinds < 2) return;
        const number = this.mark(operation, way, guard);
        const statement = this.marked(frame, number, guard);
        if (statement !== null) frame.statement(statement);
    }

    // `return`, `break` or `continue` through the finalizer: `way = 1`.
    waits(this: mut<Scopes>, frame: mut<Frame>, guard: Guard, operation: OperationId): void {
        const released = this.rest(operation, wayReleased, guard.protect);
        const left = this.rest(operation, wayLeft, guard.protect);
        const key = this.signatures.before(left + 1, released);
        const number = this.finalizers.number(this.source.code.body, guard, new Edge(operation, wayLeft), key, false);
        const statement = this.marked(frame, number, guard);
        if (statement !== null) frame.statement(statement);
    }

    // Behind a finalizer: what the errors that waited release up to the next one.
    failed(this: mut<Scopes>, frame: mut<Frame>, guard: Guard): void {
        const way = guard.way;
        for (let position: uint32 = 0; position < this.finalizers.count(); position += 1) {
            const row = this.finalizers.row(position);
            if (way === null || !row.protect.same(guard.protect) || !row.fails) continue;
            frame.enter();
            this.propagate(frame, row.edge, guard.protect);
            const inside = frame.leave();
            if (row.number === 0) include(frame, inside);
            else if (inside.count() !== 0) {
                const number = integer(frame.link.tree, row.number);
                const test = binary(frame.link.tree, operatorEqual, way, number);
                const block = frame.link.tree.block(inside);
                frame.statement(new If(test, block, null));
            }
        }
    }

    // The body was closed at this point.
    closed(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        this.flags.on(frame, operation, wayClosed);
        this.propagate(frame, new Edge(operation, wayClosed), null);
    }

    // The same finalizer must receive the pending way and resume its remaining releases.
    private propagate(this: mut<Scopes>, frame: mut<Frame>, edge: Edge, after: OperationId | null): void {
        const guard = this.finalizers.continuing(this.source, edge.way);
        this.store(frame, edge.operation, edge.way, guard);
        const lists = this.segment(edge.operation, edge.way, after, guard, after !== null);
        if (lists.count() === 0) return;
        const steps = releaseLists(frame, this.source, new Lists(this.plan.releases, this.flags), lists, null);
        const statements = steps.finish(frame.link);
        include(frame, statements);
    }

    // What is released on this way out of the operation up to the next finalizer, in all scopes except one.
    private signature(this: mut<Scopes>, operation: OperationId, way: EdgeWay, except: ScopeId | null): uint32 {
        let lists = new Uint32Vector(0xffff_ffff);
        let next = this.plan.exits.first(operation);
        while (next !== null) {
            const id: ExitId = next;
            next = this.plan.exits.after(id);
            const exit = this.exit(id);
            if (!exit.edge.way.same(way) || !this.plan.exits.matters(id) || !this.within(exit.scope, this.finalizers.around())) continue;
            if (except === null || !exit.scope.same(except)) lists.append(this.plan.releases.of(exit.releases));
        }
        return this.numbered(lists);
    }

    // What follows belongs to the `try` with this signature and this number for the finalizer.
    private inside(this: mut<Scopes>, frame: mut<Frame>, signature: uint32, mark: uint32): void {
        if (signature === this.attempts.signature && mark === this.attempts.mark) return;
        this.close(frame);
        if (signature !== 0 || mark !== 0) this.attempts.begin(frame, signature, mark);
    }

    // The end of the statements that share a `try`.
    close(this: mut<Scopes>, frame: mut<Frame>): void {
        if (!this.attempts.open) return;
        frame.flush();
        const number = this.attempts.mark;
        const mark = number === 0 ? null : this.marked(frame, number, this.finalizers.around());
        const lists = this.signatures.all(this.attempts.signature);
        const releases = releaseLists(frame, this.source, new Lists(this.plan.releases, this.flags), lists, mark);
        this.attempts.end(frame, releases);
    }

    // Before an operation that is no block. One that cannot fail stands wherever it is.
    before(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        this.flags.before(frame, operation);
        const releases = this.plan.exits.shortensThrows(operation) || this.plan.exits.replacedThrows(operation);
        if (!this.source.fails(operation) && !releases) return;
        const way = releases ? wayReleased : wayFailed;
        const signature = this.signature(operation, way, null);
        const guard = this.finalizers.around();
        const mark = this.mark(operation, way, guard);
        this.inside(frame, signature, mark);
    }

    // The release of the previous value of a `Write`, which comes before the store.
    previous(frame: mut<Frame>, operation: OperationId): IdList<Statement> {
        const list = this.plan.releases.of(this.source.code.facts.operations.at(operation).previous);
        const steps = releaseList(frame, this.source, new Lists(this.plan.releases, this.flags), list);
        return steps.finish(frame.link);
    }

    // The end of a scope: its last operation has completed.
    end(this: mut<Scopes>, frame: mut<Frame>, scope: ScopeId, last: OperationId): void {
        let next = this.plan.exits.first(last);
        while (next !== null) {
            const id: ExitId = next;
            next = this.plan.exits.after(id);
            const exit = this.exit(id);
            if (!exit.scope.same(scope) || !exit.edge.way.same(wayCompleted)) continue;
            const list = this.plan.releases.of(exit.releases);
            if (list !== 0) this.finish(frame, scope, last, list);
            return;
        }
    }

    private finish(this: mut<Scopes>, frame: mut<Frame>, scope: ScopeId, last: OperationId, list: uint32): void {
        // The value that the scope gives is computed before.
        frame.settled();
        this.close(frame);
        if (this.plan.releases.throws(list)) {
            const signature = this.signature(last, wayReleased, scope);
            const guard = this.finalizers.around();
            const mark = this.mark(last, wayReleased, guard);
            this.inside(frame, signature, mark);
        }
        const steps = releaseList(frame, this.source, new Lists(this.plan.releases, this.flags), list);
        const statements = steps.finish(frame.link);
        include(frame, statements);
    }

    // Before a `Leave`: the releases of all scopes that it leaves up to the next finalizer, from the inner to the outer ones.
    leaving(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        this.flags.on(frame, operation, wayLeft);
        this.further(frame, operation, null);
    }

    // The same behind the finalizer of `after`.
    further(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId, after: OperationId | null): void {
        const around = this.finalizers.around();
        const lists = this.segment(operation, wayLeft, after, around, false);
        if (lists.count() === 0) return this.thrown(frame, operation);
        const throws = this.throws(lists);
        frame.settled();
        this.close(frame);
        if (throws) this.store(frame, operation, wayReleased, around);
        const steps = releaseLists(frame, this.source, new Lists(this.plan.releases, this.flags), lists, null);
        const statements = steps.finish(frame.link);
        if (!throws) include(frame, statements);
        else {
            const failed = this.segment(operation, wayReleased, after, around, false);
            if (failed.count() === 0) include(frame, statements);
            else {
                const releases = releaseLists(frame, this.source, new Lists(this.plan.releases, this.flags), failed, null);
                guard(frame, statements, releases);
            }
        }
        this.thrown(frame, operation);
    }

    // The number of a `throw` for the finalizer around it.
    private thrown(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        if (!failure(this.source.code, new Edge(operation, wayLeft))) return;
        const around = this.finalizers.around();
        if (around === null || around.kinds < 2) return;
        this.close(frame);
        this.store(frame, operation, wayLeft, around);
    }

    // Only this segment can fail before the next finalizer.
    private throws(lists: Uint32Vector): boolean {
        for (let i: uint32 = 0; i < lists.count(); i += 1) if (this.plan.releases.throws(lists.at(i))) return true;
        return false;
    }
}

// The variable for the number of the way that waits, as a field if it has to be there after a point.
function wayVariable(frame: mut<Frame>, lasting: boolean): ExpressionId {
    const type = frame.link.plain(intrinsicUInt32);
    const none = integer(frame.link.tree, 0);
    const field = lasting ? frame.field("way", type, none) : null;
    const way = frame.link.tree.bindings.add(new Binding("way"));
    return field ?? reference(frame.link.tree, way);
}

function errorVariable(frame: mut<Frame>, lasting: boolean): ExpressionId {
    const failed = frame.link.runtimeType(runtimeFailure);
    const type = typeOf1(frame.link, intrinsicOptional, failed);
    const none = frame.link.tree.expressions.add(absent);
    const field = lasting ? frame.field("error", type, none) : null;
    const row = frame.link.tree.bindings.add(new Binding("error"));
    return field ?? reference(frame.link.tree, row);
}
