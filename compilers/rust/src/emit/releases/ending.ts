import { joinParts, separatePart } from "../values/build.js";
import {
    type ActionId,
    ByFlag,
    EndRemaining,
    IfReady,
    Install,
    Lose,
    type Release,
    RunEnd,
    Select,
    AfterLoop,
    Caller,
    CallerError,
    Closer,
    Completed,
    type Context,
    Finalizer,
    First,
    Handler,
    LoopBody,
    LoopStep,
    Next,
    Paused,
    Possible,
    Replace,
    ResumeWaiting,
    type RouteId,
    Shorten,
    Start,
    type StartId,
    Stop,
} from "@core/bodies/release";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { Value, Raising, ClosingBody } from "@core/bodies/ways";
import { Yield } from "@core/operations/control";
import { Edge } from "@core/bodies/edge";
import type { OperationId } from "@core/operations/operation";
import { Write } from "@core/operations/transfer";
import { FieldStep } from "@core/storage/place";
import { Binding } from "../../tree/binding.js";
import type { Slot } from "@core/storage/slot";
import {
    Error,
    type ImplicitlyCopyable,
    type borrow,
    is,
    move,
    type mut,
    type origins,
    type owned,
    type uint32,
} from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import { type Projection, wholeEnd } from "@program/targets/control/releases";
import type { Block } from "../../tree/block.js";
import { Forms } from "../types/typing.js";
import { initializer } from "../types/packing.js";
import { identity } from "../../layout/class.js";
import { Address, Builtin, type Expression, Initializer, Method, ObjectValue } from "../../tree/expression.js";
import {
    Branch,
    CatchError,
    Destroy,
    End,
    Endings,
    Hold,
    Evaluate,
    Finish,
    Return,
    type Statement,
    exitLoop,
    nextIteration,
} from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { failedEnd, fallsThrough } from "../control/control.js";
import { Arms, save } from "../control/finalizer.js";
import type { Frame } from "../frame/frame.js";
import { transfer, written } from "../operations/transfer.js";
import { taken } from "../slots/operand.js";
import { removeValue } from "../slots/space.js";
import { Access, place } from "../values/place.js";
import { Flags } from "./flags.js";
import { releasedInputs } from "./release.js";

class Held implements ImplicitlyCopyable {
    readonly write: OperationId;
    readonly end: ActionId;
    readonly address: Id<Expression>;
    readonly value: Id<Expression>;

    constructor(write: OperationId, end: ActionId, address: Id<Expression>, value: Id<Expression>) {
        this.write = write;
        this.end = end;
        this.address = address;
        this.value = value;
    }
}

function hold(tree: mut<Tree>, out: mut<IdList<Statement>>, name: string, value: Id<Expression>): Id<Expression> {
    const local = tree.bindings.add(new Binding(null, name, false, null));
    out.append(tree.addStatement(new Hold(local, value)));
    return tree.read(local);
}

// A position on one checked route. A closed wait has already ended its
// outstanding request, so its first RunEnd consumes the returned Result.
class Position implements ImplicitlyCopyable {
    readonly context: Start | Context;
    readonly closed: boolean;
    readonly held: Held | null;
    readonly joined: boolean;
    constructor(context: Start | Context, closed: boolean, held: Held | null, joined: boolean) {
        this.joined = joined;
        this.held = held;
        this.context = context;
        this.closed = closed;
    }
}

// Compare the identities needed at the Rust transfer. In particular, two
// failures with the same remaining actions can still enter different catches.
function sameExit(code: Verified, left: RouteId, right: RouteId): boolean {
    const a = code.arrival(left);
    const b = code.arrival(right);
    const w = a.waiting;
    const v = b.waiting;
    if (w === null ? v !== null : v === null || !w.same(v)) {
        return false;
    }
    const c = a.closing;
    const d = b.closing;
    if (c === null ? d !== null : d === null || !c.same(d)) {
        return false;
    }
    const x = code.route(left).to;
    const y = code.route(right).to;
    if (is<CallerError>(x) && is<CallerError>(y)) {
        return x.error.same(y.error);
    }
    if (is<Closer>(x) && is<Closer>(y)) {
        const e = x.error;
        const f = y.error;
        return e !== null && f !== null && e.same(f);
    }
    if (is<Handler>(x) && is<Handler>(y)) {
        return x.protect.same(y.protect) && x.error.same(y.error);
    }
    return is<Finalizer>(x) && is<Finalizer>(y) && x.waiting.same(y.waiting);
}

export class Ending {
    readonly frame: borrow<Frame, frame>;
    readonly code: borrow<Verified, code>;
    readonly program: borrow<Program, program>;
    readonly plan: Projection;
    readonly flags: origins<Flags, code>;
    readonly inputs: Uint32Vector;

    constructor(tree: mut<Tree>, code: Verified, frame: Frame, program: Program, plan: owned<Projection>) {
        this.frame = frame;
        this.code = code;
        this.program = program;
        this.plan = move(plan);
        this.flags = new Flags(code, tree);
        this.inputs = releasedInputs(program, code, frame.layout.releasing);
    }

    // The collection helper detaches and finishes the entire range, including
    // a pending installation. Its Err belongs to the action, not the call.
    shortened(id: OperationId): IdList<Start> {
        let failures = new IdList<Start>();
        const starts = this.code.starts(id);
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const start = this.code.at(starts, i);
            if (!is<Shorten>(this.code.start(start).site)) {
                continue;
            }
            const answer = this.code.answer(start);
            if (!is<Possible>(answer)) {
                continue;
            }
            const action = this.code.route(answer.route).first;
            if (action === null || !is<EndRemaining>(this.code.action(action).work)) {
                throw new Error("Missing detached range");
            }
            if (this.plan.fails(action)) {
                failures.append(failedEnd(this.code, action, this.code.start(start)));
            }
        }
        return move(failures);
    }

    // Only the operation's own error can take the short path. A failed end,
    // saved exit or flag update still needs the checked statements.
    propagates(ids: IdList<Start>): boolean {
        if (
            ids.count() !== 1 ||
            this.frame.waits ||
            this.frame.yields ||
            !this.frame.layout.selection.failures.body(this.frame.uses.body)
        ) {
            return false;
        }
        const id = ids.at(0);
        const start = this.code.start(id);
        if (!is<Edge>(start.site) || start.waiting !== null || start.closing !== null) {
            return false;
        }
        if (this.plan.changes(id).count() !== 0) {
            return false;
        }
        const answer = this.code.answer(id);
        if (!is<Possible>(answer)) {
            return false;
        }
        const arrival = this.code.arrival(answer.route);
        if (arrival.waiting !== null || arrival.closing !== null) {
            return false;
        }
        const route = this.code.route(answer.route);
        const reason = route.reason;
        const to = route.to;
        return route.first === null && is<Raising>(reason) && is<CallerError>(to) && reason.error.same(to.error);
    }

    block(tree: mut<Tree>, ids: IdList<Start>, closed: boolean): Block | null {
        if (ids.count() === 0) {
            return null;
        }
        let rows = new IdList<Statement>();
        this.paths(tree, ids, closed, rows);
        return tree.block(rows);
    }

    paths(tree: mut<Tree>, ids: IdList<Start>, closed: boolean, out: mut<IdList<Statement>>): void {
        let arms = new Arms();
        let work = false;
        for (let i: uint32 = 0; i < ids.count(); i += 1) {
            const id = ids.at(i);
            const start = this.code.start(id);
            const waiting = start.waiting;
            if (waiting !== null && !tree.saved(this.frame.uses.body, waiting.position)) {
                continue;
            }
            const answer = this.code.answer(id);
            if (!is<Possible>(answer)) {
                throw new Error("Impossible start in Rust block");
            }
            const to = this.code.route(answer.route).to;
            const resume = is<ResumeWaiting>(to);
            if (ids.count() === 1 && !resume) {
                return this.enter(tree, id, closed, out, null);
            }
            let rows = new IdList<Statement>();
            this.enter(tree, id, closed, rows, null);
            if (rows.count() !== 0) {
                work = true;
            }
            const block = tree.block(rows);
            arms.add(tree, this.code, start, block, resume);
        }
        if (work) {
            const dispatch = arms.finish(tree);
            out.append(tree.addStatement(dispatch));
        }
    }

    private enter(
        tree: mut<Tree>,
        id: StartId,
        closed: boolean,
        out: mut<IdList<Statement>>,
        saved: Held | null,
    ): void {
        const answer = this.code.answer(id);
        if (!is<Possible>(answer)) {
            throw new Error("Impossible departure");
        }
        this.flags.on(tree, this.plan, id, out);
        const start = this.code.start(id);
        const site = start.site;
        const held = is<Replace>(site) ? this.freeze(tree, site, answer.route, out) : saved;
        this.route(tree, answer.route, new Position(start, closed, held, false), out);
    }

    // Rust can move a local or a direct field. Through a loan or a
    // collection projection only the checked old end may take the value.
    private freeze(tree: mut<Tree>, site: Replace, id: RouteId, out: mut<IdList<Statement>>): Held | null {
        const first = this.code.route(id).first;
        if (first === null || !this.plan.work(first) || !is<RunEnd>(this.code.action(first).work)) {
            return null;
        }
        const op = this.code.body.row(site.write).operation;
        if (!is<Write>(op)) {
            throw new Error("Expected a checked replacement");
        }
        const path = this.code.body.place(op.place);
        for (let i: uint32 = 0; i < path.steps.count; i += 1) {
            if (is<FieldStep>(this.code.body.step(this.code.body.at(path.steps, i)))) {
                continue;
            }
            const target = place(tree, this.frame, this.program, this.code, new Access(op.place, true, false));
            if (target === null) {
                throw new Error("Missing projected destination");
            }
            const location = tree.expressions.add(new Address(target, true, false));
            const address = hold(tree, out, "dest", location);
            const value = taken(tree, this.frame, this.program, op.value);
            if (value === null) {
                throw new Error("Missing replacement input");
            }
            return new Held(site.write, first, address, hold(tree, out, "incoming", value));
        }
        return null;
    }

    private common(first: ActionId | null): RouteId | null {
        let current = first;
        let failure: RouteId | null = null;
        let joins = false;
        while (current !== null) {
            const id = current;
            const action = this.code.action(id);
            current = action.then;
            if (!this.plan.fails(id)) {
                continue;
            }
            const answer = action.failure;
            if (!is<Possible>(answer)) {
                throw new Error("Missing checked end failure");
            }
            const next = this.code.route(answer.route).first;
            if (current === null ? next !== null : next === null || !current.same(next)) {
                return null;
            }
            if (current !== null) {
                joins = true;
            }
            if (!sameExit(this.code, failure === null ? answer.route : failure, answer.route)) {
                return null;
            }
            failure = answer.route;
        }
        return joins ? failure : null;
    }

    private route(tree: mut<Tree>, id: RouteId, at: Position, out: mut<IdList<Statement>>): void {
        this.rest(tree, id, this.code.route(id).first, at, out);
    }

    // A consumer crossing a generator cannot branch to a Rust label
    // outside its FnMut. Split the existing route exactly at its RunEnd.
    private boundary(first: ActionId | null, source: uint32): ActionId | null {
        let current = first;
        while (current !== null) {
            const action = this.code.action(current);
            const work = action.work;
            if (is<RunEnd>(work)) {
                const end = this.code.release(work.step);
                const path = this.code.body.place(end.place);
                const root = path.root;
                if (is<Id<Slot>>(root) && path.steps.count === 0 && this.frame.name(root).position === source) {
                    return current;
                }
            }
            current = action.then;
        }
        return null;
    }

    // Only the caller exits the Rust routine. A handler, resumed route
    // or nested walk may still have work to do before the binding expires.
    private implicit(tree: Tree, id: RouteId, action: ActionId, at: Position): boolean {
        const to = this.code.route(id).to;
        if (!is<Caller | CallerError>(to) || at.closed || at.held !== null || at.joined) {
            return false;
        }
        if (this.frame.waits || this.frame.yields || this.frame.layout.rounds.consumer(this.frame.uses.body)) {
            return false;
        }
        if (this.code.action(action).then !== null || !this.plan.work(action)) {
            return false;
        }
        const slot = wholeEnd(this.code, action);
        if (slot === null || this.frame.building(slot) || this.frame.pending(this.code, slot)) {
            return false;
        }
        if (tree.bindings.at(this.frame.name(slot)).manual) {
            return false;
        }
        return this.frame.layout.drops(this.program, this.code.body.slot(slot).type);
    }

    private rest(
        tree: mut<Tree>,
        id: RouteId,
        first: ActionId | null,
        at: Position,
        out: mut<IdList<Statement>>,
    ): void {
        const source = tree.walking();
        if (source !== null) {
            const split = this.boundary(first, source);
            if (split !== null) {
                this.actions(tree, first, at, out, split);
                let suffix = new IdList<Statement>();
                const index = tree.leave();
                this.rest(tree, id, split, new Position(at.context, false, at.held, false), suffix);
                tree.enter(index);
                const reason = this.code.route(id).reason;
                const error = is<Raising>(reason) || (is<ClosingBody>(reason) && reason.error !== null);
                const rest = tree.block(suffix);
                out.append(tree.depart(index, rest, error));
                return;
            }
        }
        const failure = this.common(first);
        if (source === null && first !== null && this.implicit(tree, id, first, at)) {
            this.flags.on(tree, this.plan, first, out);
        } else if (failure === null) {
            this.actions(tree, first, at, out, null);
        } else {
            let rows = new IdList<Statement>();
            let failed = new IdList<Statement>();
            this.actions(tree, first, new Position(at.context, at.closed, at.held, true), rows, null);
            this.destination(tree, failure, failed, null);
            const ends = new Endings(tree.block(rows), tree.block(failed));
            out.append(tree.addStatement(ends));
        }
        this.destination(tree, id, out, at.context);
    }

    private destination(
        tree: mut<Tree>,
        id: RouteId,
        out: mut<IdList<Statement>>,
        start: Start | Context | null,
    ): void {
        const to = this.code.route(id).to;
        if (is<First | Next | Completed | Paused>(to)) {
            return;
        }
        if (is<ResumeWaiting>(to)) {
            const resume = this.code.waiting(to.waiting).resume;
            return this.route(tree, resume, new Position(this.code.arrival(id), false, null, false), out);
        }
        if (is<Finalizer>(to)) {
            out.append(tree.pause(this.frame.uses.body, save(this.code, to.waiting)));
        } else if (is<AfterLoop>(to)) {
            out.append(tree.addStatement(exitLoop(to.loop.position)));
        } else if (is<LoopStep>(to)) {
            if (!fallsThrough(this.code, this.frame, start, to.loop.position)) {
                out.append(tree.addStatement(nextIteration(to.loop.position)));
            }
        } else if (is<LoopBody>(to)) {
            return;
        } else if (is<Handler>(to)) {
            out.append(tree.addStatement(new CatchError(this.frame.name(to.error))));
        } else if (is<CallerError>(to)) {
            if (this.frame.waits || this.frame.yields) {
                out.append(tree.addStatement(new Finish(null, true, false)));
            } else {
                out.append(tree.addStatement(new Return(null, false, true)));
            }
        } else if (is<Closer>(to)) {
            out.append(tree.addStatement(new Finish(null, to.error !== null, true)));
        } else if (is<Caller>(to)) {
            const result = to.result;
            const value = is<Value>(result) ? this.result(tree, result) : null;
            if (this.frame.waits || this.frame.yields) {
                out.append(tree.addStatement(new Finish(value, false, false)));
            } else {
                out.append(
                    tree.addStatement(
                        new Return(value, this.frame.layout.selection.failures.body(this.frame.uses.body), false),
                    ),
                );
            }
        } else if (is<Stop>(to)) {
            this.stop(tree, out);
        } else {
            throw new Error("Unknown destination");
        }
    }

    stop(tree: mut<Tree>, out: mut<IdList<Statement>>): void {
        const args = tree.expressions.run(new IdList<Expression>());
        const stop = tree.expressions.add(new Builtin("unreachable!", args, false));
        out.append(tree.addStatement(new Evaluate(stop)));
    }

    // After the last field write the checked owner is the whole receiver.
    // Its storage is still the separate locals on both return and failure.
    private assemble(tree: mut<Tree>, receiver: Id<Slot>): Id<Expression> {
        const type = this.code.body.slot(receiver).type;
        let fields = new IdList<Initializer>();
        for (let i: uint32 = 0; i < this.frame.fields; i += 1) {
            const part = tree.read(this.frame.field(i));
            const field = initializer(tree, new Forms(this.program, this.frame.layout), type, i, part);
            fields.append(tree.initializers.add(field));
        }
        const parts = tree.initializers.run(fields);
        return tree.expressions.add(
            new ObjectValue(this.frame.layout.structs.path(type), parts, identity(this.program, type)),
        );
    }

    private result(tree: mut<Tree>, value: Value): Id<Expression> {
        const receiver = this.frame.building(value.slot);
        if (receiver && this.frame.assembled) {
            return this.assemble(tree, value.slot);
        }
        const answer = taken(tree, this.frame, this.program, value.slot);
        if (answer === null) {
            throw new Error("Missing checked result");
        }
        if (!this.frame.pending(this.code, value.slot)) {
            return answer;
        }
        const held = tree.expressions.add(new Method(answer, "take"));
        return tree.expressions.add(new Method(held, "unwrap"));
    }

    private install(tree: mut<Tree>, work: Install, out: mut<IdList<Statement>>): void {
        const write = this.code.body.row(work.write).operation;
        if (!is<Write>(write)) {
            throw new Error("Expected checked install");
        }
        if (this.frame.uses.placedStore(this.program, this.code, work.write, write)) {
            const root = this.code.body.place(write.place).root;
            if (
                is<Id<Slot>>(root) &&
                !this.frame.pending(this.code, root) &&
                !tree.bindings.at(this.frame.name(root)).manual
            ) {
                const value = written(tree, this.frame, this.program, this.code, work.write);
                if (value === null) {
                    throw new Error("Missing placed input");
                }
                tree.substitute(this.frame.name(root), value);
                return;
            }
        }
        const store = transfer(tree, this.frame, this.program, this.code, work.write);
        if (store === null) {
            throw new Error("Missing Rust installation");
        }
        out.append(tree.addStatement(store));
    }

    private actions(
        tree: mut<Tree>,
        first: ActionId | null,
        at: Position,
        out: mut<IdList<Statement>>,
        until: ActionId | null,
    ): void {
        let current = first;
        while (current !== null) {
            if (until !== null && current.same(until)) {
                return;
            }
            const id = current;
            const action = this.code.action(id);
            const work = action.work;
            current = action.then;
            if (is<Select>(work) && this.plan.work(id)) {
                let yes = new IdList<Statement>();
                let no = new IdList<Statement>();
                const arm = new Position(at.context, false, at.held, false);
                this.actions(tree, work.yes, arm, yes, null);
                this.actions(tree, work.no, arm, no, null);
                const test = this.flags.value(tree, work.flag);
                const branch = new Branch(test, tree.block(yes), tree.block(no));
                out.append(tree.addStatement(branch));
                this.flags.on(tree, this.plan, id, out);
            } else if (is<RunEnd>(work) && this.plan.work(id)) {
                const release = this.code.release(work.step);
                const when = release.when;
                const consume = at.closed && first !== null && first.same(id) && this.claim(at.context, release);
                const step = new Position(at.context, consume, at.held, at.joined);
                if (is<ByFlag>(when)) {
                    let guarded = new IdList<Statement>();
                    this.run(tree, id, step, guarded);
                    const test = this.flags.value(tree, when.flag);
                    const branch = new Branch(test, tree.block(guarded), tree.block(new IdList<Statement>()));
                    out.append(tree.addStatement(branch));
                } else {
                    this.run(tree, id, step, out);
                }
            } else {
                this.flags.on(tree, this.plan, id, out);
                if (!this.plan.work(id)) {
                    continue;
                }
                if (is<Install>(work)) {
                    // A granted FirstStore contributes its input to the literal.
                    // Its flag changes above still belong to this action.
                    if (this.frame.uses.literalField(work.write) !== null) {
                        continue;
                    }
                    const held = at.held;
                    if (held !== null && held.write.same(work.write)) {
                        // The exclusive place already holds the incoming owner.
                        // Visibility and order flags change here on either route.
                        continue;
                    }
                    this.install(tree, work, out);
                } else if (is<Lose>(work)) {
                    const result = work.result;
                    if (is<Value>(result)) {
                        const owner = this.result(tree, result);
                        this.end(tree, id, owner, at, out);
                    }
                } else {
                    throw new Error("Missing Rust end of remaining parts");
                }
            }
        }
    }

    // A Yield without an item duty starts directly with an unrelated end.
    // A pending wait always disposes its own outstanding work first.
    private claim(context: Start | Context, release: Release): boolean {
        if (!is<Start>(context)) {
            return false;
        }
        const edge = context.site;
        if (!is<Edge>(edge)) {
            return false;
        }
        const op = this.code.body.row(edge.operation).operation;
        return !is<Yield>(op) || is<IfReady>(release.when);
    }

    private run(tree: mut<Tree>, id: ActionId, at: Position, out: mut<IdList<Statement>>): void {
        const work = this.code.action(id).work;
        if (!is<RunEnd>(work)) {
            throw new Error("Expected checked end");
        }
        this.flags.on(tree, this.plan, id, out);
        const release = this.code.release(work.step);
        if (at.closed) {
            return this.end(tree, id, null, at, out);
        }
        if (is<IfReady>(release.when)) {
            throw new Error("IfReady requires pending offer");
        }
        const held = at.held;
        const owner = held !== null && held.end.same(id) ? this.displace(tree, held) : this.owner(tree, release);
        // A plain end can still need the iterative release of recursive storage.
        if (!this.frame.layout.releasing.has(release.type)) {
            out.append(tree.addStatement(new Destroy(owner, true, false)));
        } else {
            this.end(tree, id, owner, at, out);
        }
    }

    // A projected destination is exclusively borrowed from evaluation
    // to install. Keep it initialized while ending the displaced value.
    private displace(tree: mut<Tree>, held: Held): Id<Expression> {
        let args = new IdList<Expression>();
        args.append(held.address);
        args.append(held.value);
        const inputs = tree.expressions.run(args);
        return tree.expressions.add(new Builtin("core::mem::replace", inputs, false));
    }

    private owner(tree: mut<Tree>, release: Release): Id<Expression> {
        const code: borrow<Verified> = this.code;
        const path = code.body.place(release.place);
        const root = path.root;
        const separate = this.frame.assembled && is<Id<Slot>>(root) && this.frame.building(root);
        if (separate && path.steps.count === 0 && is<Id<Slot>>(root)) {
            return this.assemble(tree, root);
        }
        const value = place(tree, this.frame, this.program, code, new Access(release.place, false, false));
        if (value === null) {
            throw new Error("Missing checked end place");
        }
        if (separate || !is<Id<Slot>>(root)) {
            return value;
        }
        if (this.frame.pending(code, root)) {
            const held = tree.expressions.add(new Method(value, "take"));
            return tree.expressions.add(new Method(held, "unwrap"));
        }
        if (!this.frame.building(root) && !tree.bindings.at(this.frame.name(root)).manual) {
            return value;
        }
        const name = this.frame.name(root);
        if (tree.bindings.at(name).parts !== null) {
            const forms = new Forms(this.program, this.frame.layout);
            const type = code.body.slot(root).type;
            return path.steps.count === 0
                ? joinParts(tree, forms, name, type, true)
                : separatePart(tree, forms, type, value);
        }
        if (path.steps.count !== 0) {
            return value;
        }
        const source = tree.read(name);
        return removeValue(tree, source);
    }

    private endType(id: ActionId): TypeId {
        const work = this.code.action(id).work;
        if (is<RunEnd>(work)) {
            return this.code.release(work.step).type;
        }
        if (is<Lose>(work) && is<Value>(work.result)) {
            return this.code.body.slot(work.result.slot).type;
        }
        throw new Error("Missing type for a released owner");
    }

    private end(
        tree: mut<Tree>,
        id: ActionId,
        value: Id<Expression> | null,
        at: Position,
        out: mut<IdList<Statement>>,
    ): void {
        const type = this.endType(id);
        const executor = value !== null && this.frame.layout.releaseExecutor(type) !== null;
        if (!this.plan.fails(id)) {
            const statement: Statement =
                value === null || this.frame.layout.releasing.throws(type)
                    ? new End(value, null, false, executor)
                    : new Destroy(value, false, executor);
            out.append(tree.addStatement(statement));
            return;
        }
        const failed = failedEnd(this.code, id, at.context);
        let rows = new IdList<Statement>();
        if (at.joined) {
            this.flags.on(tree, this.plan, failed, rows);
        } else {
            this.enter(tree, failed, false, rows, at.held);
        }
        const body = tree.block(rows);
        out.append(tree.addStatement(new End(value, body, at.joined, executor)));
    }
}
