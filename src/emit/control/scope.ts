import type { BodyRows } from "@core/bodies/body";
import { IdList } from "@base/identity/list";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type EdgeWay, wayClosed, wayCompleted, wayFailed, wayLeft, wayReleased } from "@core/bodies/edge";
import type { LoopId, ScopeId } from "@core/storage/marks";
import { Advance, BreakExit, ContinueExit, Leave, type Loop, Scope } from "@core/operations/control";
import type { OperationId, OperationRow } from "@core/operations/operation";
import type { ScopeExit } from "@core/bodies/release";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "@platform/list";
import { Id } from "@base/identity/id";
import { type borrow, is, move, type mut, type origins, type uint32 } from "@platform/core";
import { Binding } from "../../tree/binding.js";
import { type Statement, Variable } from "../../tree/statement.js";
import { type Cases, Numbers } from "@program/targets/cases";
import { type ExitId, type Exits, failure } from "@program/targets/exits";
import { integer, reference } from "../frame/expression.js";
import { Flags } from "../releases/flags.js";
import type { Frame } from "../frame/frame.js";
import type { Outline } from "@program/rows/outline";
import type { Region, Regions } from "@program/targets/regions";
import { releaseList } from "../releases/release.js";
import { assign } from "../slots/result.js";
import type { Source } from "../frame/source.js";
import { Handlers, Open } from "../releases/handler.js";

// Writes what each scope releases, and the numbers that say which list applies.
export class Scopes {
    private readonly source: borrow<Source, source>;
    private readonly outline: borrow<Outline, outline>;
    private readonly exits: borrow<Exits, exits>;
    private readonly regions: borrow<Regions, regions>;
    private numbers: origins<Numbers, source | outline | exits>;
    flags: Flags;
    private handlers: origins<Handlers, source>;
    private cases: List<Cases>;
    private open: List<Open>;
    // For each open region one more than the number that its variable has here, or zero if that is not known.
    private known: Uint32Vector;
    // For each scope one more than its position in `open`, or zero.
    private places: Uint32Vector;
    // One past the request and the loop that owns the iterator, by loop mark.
    private requests: Uint32Vector;
    private loops: Uint32Vector;

    constructor(source: Source, outline: Outline, exits: Exits, regions: Regions) {
        this.source = source;
        this.outline = outline;
        this.exits = exits;
        this.regions = regions;
        this.numbers = new Numbers(source.code, outline, exits);
        this.flags = new Flags(source);
        this.handlers = new Handlers(source);
        this.cases = createList<Cases>();
        this.open = createList<Open>();
        this.known = new Uint32Vector(0xffff_ffff);
        this.places = zeros(source.code.body.rows.scopes.count());
        const count: uint32 = source.form.waits ? source.code.body.rows.loops.count() : 0;
        this.requests = zeros(count);
        this.loops = zeros(count);
    }

    region(scope: ScopeId): Region | null { return this.regions.at(scope); }

    // A round of a sequence starts with Advance in its own scope. JavaScript asks for the item outside that scope.
    loop(this: mut<Scopes>, frame: mut<Frame>, id: OperationId, loop: Loop): void {
        if (!this.source.form.waits || loop.body.count === 0) return;
        const rows: borrow<BodyRows> = this.source.code.body.rows;
        const round = rows.operations.at(rows.operation(loop.body, 0)).operation;
        if (!is<Scope>(round) || round.body.count === 0) return;
        const first = rows.operation(round.body, 0);
        const advance = rows.operations.at(first).operation;
        if (!is<Advance>(advance) || !advance.waits) return;
        this.requests.replace(loop.mark.position, first.position + 1);
        this.loops.replace(loop.mark.position, id.position + 1);
        this.again(frame, loop.mark);
    }

    // All ways to the next implicit request pass here, after the releases of the preceding round.
    again(this: mut<Scopes>, frame: mut<Frame>, loop: LoopId): void {
        if (!this.source.form.waits) return;
        const next = this.requests.at(loop.position);
        if (next === 0) return;
        const request = new Id<OperationRow>(next - 1);
        this.on(frame, request, wayFailed);
        this.on(frame, request, wayClosed);
        this.flags.on(frame, request, wayFailed);
        this.flags.on(frame, request, wayClosed);
    }

    // Before an operation. What is computed so far is computed with the old numbers.
    before(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        const step = this.source.code.body.rows.operations.at(operation).operation;
        if (is<Advance>(step) && step.waits) return;
        this.on(frame, operation, wayFailed);
        this.on(frame, operation, wayClosed);
        if (this.exits.shortensThrows(operation)) this.on(frame, operation, wayReleased);
        this.flags.before(frame, operation);
    }

    after(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void { this.flags.completed(frame, operation); }

    // Sets the numbers of the open regions for one way out of an operation.
    private on(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId, way: EdgeWay): void {
        let next = this.exits.first(operation);
        while (next !== null) {
            const exit = this.source.code.facts.exits.at(next);
            const number = this.numbers.at(next);
            next = this.exits.after(next);
            if (number === null || !exit.edge.way.same(way)) continue;
            const place = this.places.at(exit.scope.position);
            if (place !== 0) this.set(frame, place - 1, number);
        }
    }

    private set(this: mut<Scopes>, frame: mut<Frame>, place: uint32, number: uint32): void {
        const state = rowAt(this.open, place).state;
        if (state === null || this.known.at(place) === number + 1) return;
        const target = reference(frame.link.tree, state);
        const value = integer(frame.link.tree, number);
        assign(frame, target, value);
        this.known.replace(place, number + 1);
    }

    // The numbers that hold at this point, to come back to them in another branch.
    numbersHere(): Uint32Vector {
        let result = new Uint32Vector(0xffff_ffff);
        for (let place: uint32 = 0; place < this.known.count(); place += 1) result.append(this.known.at(place));
        return move(result);
    }

    restore(this: mut<Scopes>, numbers: Uint32Vector): void {
        for (let place: uint32 = 0; place < numbers.count(); place += 1) this.known.replace(place, numbers.at(place));
    }

    // Two ways come together. A number is known if both agree.
    join(this: mut<Scopes>, numbers: Uint32Vector): void {
        for (let place: uint32 = 0; place < numbers.count(); place += 1) if (this.known.at(place) !== numbers.at(place)) this.known.replace(place, 0);
    }

    // Control can come here from any operation inside this one, which began with these numbers.
    meet(this: mut<Scopes>, operation: OperationId, numbers: Uint32Vector): void {
        this.restore(numbers);
        for (let place: uint32 = 0; place < this.known.count(); place += 1) {
            const known = this.known.at(place);
            if (known !== 0 && this.changes(rowAt(this.open, place).scope, operation, known - 1)) this.known.replace(place, 0);
        }
    }

    // Whether an exit inside the operation has another number.
    private changes(scope: ScopeId, operation: OperationId, known: uint32): boolean {
        const run = this.source.code.facts.scopes.at(scope);
        for (let position: uint32 = 0; position < run.count; position += 1) {
            const exit = this.source.code.facts.pool.at<ScopeExit>(run, position);
            if (!this.numbers.changes(exit, known)) continue;
            if (this.outline.contains(operation, this.source.code.facts.exits.at(exit).edge.operation)) return true;
        }
        return false;
    }

    // The number of the first exit in the region.
    private initial(scope: ScopeId, block: uint32): uint32 {
        const run = this.source.code.facts.scopes.at(scope);
        let first: uint32 | null = null;
        let result: uint32 = 0;
        for (let position: uint32 = 0; position < run.count; position += 1) {
            const exit = this.source.code.facts.pool.at<ScopeExit>(run, position);
            const number = this.numbers.at(exit);
            if (number === null) continue;
            const place = this.outline.inBlock(this.source.code.facts.exits.at(exit).edge.operation, block);
            if (first !== null && place >= first) continue;
            first = place;
            result = number;
        }
        return result;
    }

    // Begins the `try` of a scope. Its statements follow until `leave`.
    enter(this: mut<Scopes>, frame: mut<Frame>, scope: ScopeId, region: Region): void {
        const cases = this.numbers.cases(this.source.releases, scope, region);
        let state: Id<Binding> | null = null;
        let known: uint32 = 0;
        frame.flush();
        if (cases.count() > 1) {
            known = this.initial(scope, region.block);
            const binding = frame.link.tree.bindings.add(new Binding("state"));
            const value = integer(frame.link.tree, known);
            frame.statement(new Variable(binding, value));
            state = binding;
        }
        appendRow(this.cases, move(cases));
        appendRow(this.open, new Open(scope, region, state));
        this.known.append(known + 1);
        this.places.replace(scope.position, rowCount(this.open));
        frame.enter();
    }

    // The `try` with its handler. `body` is complete.
    leave(this: mut<Scopes>, frame: mut<Frame>, body: IdList<Statement>): void {
        const open = popRow(this.open);
        const cases = popRow(this.cases);
        this.known.pop();
        this.places.replace(open.scope.position, 0);
        this.handlers.write(frame, this.flags, open, cases, body);
    }

    // The end of a scope: its last operation has completed.
    end(this: mut<Scopes>, frame: mut<Frame>, scope: ScopeId, last: OperationId): void {
        let next = this.exits.first(last);
        while (next !== null) {
            const id: ExitId = next;
            next = this.exits.after(id);
            const exit = this.source.code.facts.exits.at(id);
            if (!exit.scope.same(scope) || !exit.edge.way.same(wayCompleted)) continue;
            const list: uint32 = this.numbers.placed(id) ? this.source.releases.of(exit.releases) : 0;
            this.finish(frame, last, list);
            return;
        }
    }

    private finish(this: mut<Scopes>, frame: mut<Frame>, last: OperationId, list: uint32): void {
        this.on(frame, last, wayCompleted);
        if (this.exits.endThrows(last)) this.on(frame, last, wayReleased);
        // The value that the scope gives is computed before, and the one of a `return` too.
        if (list === 0) return;
        frame.flush();
        this.handlers.whole(frame, this.flags, list);
    }

    // Before a `Leave`: the releases of all scopes that it leaves, from the inner to the outer ones.
    leaving(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        this.flags.on(frame, operation, wayLeft);
        this.on(frame, operation, wayLeft);
        const throws = this.exits.endThrows(operation);
        let lists = new Uint32Vector(0xffff_ffff);
        let next = this.exits.first(operation);
        while (next !== null) {
            const id: ExitId = next;
            next = this.exits.after(id);
            const exit = this.source.code.facts.exits.at(id);
            if (!exit.edge.way.same(wayLeft) || failure(this.source.code, exit.edge) || !this.numbers.placed(id)) continue;
            const own = this.source.releases.of(exit.releases);
            if (own !== 0) lists.append(own);
        }
        if (throws) this.on(frame, operation, wayReleased);
        this.handlers.inPlace(frame, this.flags, lists);
        if (!this.source.form.waits) return;
        const leave = this.source.code.body.rows.operations.at(operation).operation;
        if (!is<Leave>(leave)) return;
        const exit = leave.exit;
        if (is<ContinueExit>(exit)) this.again(frame, exit.loop);
        if (is<BreakExit>(exit)) {
            // IteratorClose precedes the statement following the loop.
            const owner = this.loops.at(exit.loop.position);
            if (owner !== 0) {
                const last = new Id<OperationRow>(owner - 1);
                this.on(frame, last, wayCompleted);
                this.on(frame, last, wayReleased);
            }
        }
    }

    // At the beginning of a finalizer: for each open region the variable with the number that the finalizer would replace, or null.
    save(this: mut<Scopes>, frame: mut<Frame>, protect: OperationId, finalizer: uint32): List<Id<Binding> | null> {
        let result = createList<Id<Binding> | null>();
        for (let place: uint32 = 0; place < rowCount(this.open); place += 1) {
            const open = rowAt(this.open, place);
            const restored = open.state === null ? null : this.numbers.restored(open.scope, protect, finalizer);
            let saved: Id<Binding> | null = null;
            if (open.state !== null && restored !== null && restored.number === null) {
                const binding = frame.link.tree.bindings.add(new Binding("before"));
                const value = reference(frame.link.tree, open.state);
                frame.statement(new Variable(binding, value));
                saved = binding;
            }
            appendRow<Id<Binding> | null>(result, saved);
        }
        return move(result);
    }

    // At the end of the finalizer, if control gets there. What waits goes on with its own number.
    giveBack(this: mut<Scopes>, frame: mut<Frame>, protect: OperationId, finalizer: uint32, saved: List<Id<Binding> | null>): void {
        for (let place: uint32 = 0; place < rowCount(saved); place += 1) {
            const open = rowAt(this.open, place);
            const restored = open.state === null ? null : this.numbers.restored(open.scope, protect, finalizer);
            if (open.state === null || restored === null) continue;
            const before = rowAt(saved, place);
            if (restored.number !== null) this.set(frame, place, restored.number);
            else if (before !== null) {
                const target = reference(frame.link.tree, open.state);
                const value = reference(frame.link.tree, before);
                assign(frame, target, value);
            }
        }
    }

    previousThrows(operation: OperationId): boolean { return this.exits.replacedThrows(operation); }

    // The release of the previous value of a `Write`, which comes before the store.
    previous(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): IdList<Statement> {
        const list = this.source.releases.of(this.source.code.facts.operations.at(operation).previous);
        if (this.exits.replacedThrows(operation)) this.on(frame, operation, wayReleased);
        return releaseList(frame, this.source, this.flags, list, false);
    }
}
