import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import {
    type ActionId,
    Closer,
    FailedEnd,
    Finalizer,
    Handler,
    Install,
    Possible,
    Replace,
    ResumeWaiting,
    type Route,
    type RouteId,
    type Start,
    type StartId,
    type WaitingId,
} from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { ClosingBody, Raising } from "@core/bodies/ways";
import { Protect } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type origins, type uint32 } from "@platform/core";
import { createList, type List, rowAt, rowCount } from "@platform/list";
import type { Projection } from "@program/targets/control/releases";
import { Binding } from "../../tree/binding.js";
import { Assign } from "../../tree/expression.js";
import { TruthLiteral } from "../../tree/literal.js";
import { Evaluate, If, Raise, type Statement, Variable } from "../../tree/statement.js";
import { integer, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Flags } from "./flags.js";

export class Open implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly state: Id<Binding> | null;

    constructor(scope: ScopeId, state: Id<Binding> | null) {
        this.scope = scope;
        this.state = state;
    }
}

// The native catch needs a guard only where the body can both handle
// an error and pass a closing error through to its caller.
function canPass(code: Verified): boolean {
    for (let i: uint32 = 0; i < code.routeCount(); i += 1) {
        const to = code.route(new Id<Route>(i)).to;
        if (!is<Closer>(to) || to.error === null) {
            continue;
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.row(id).operation;
            if (is<Protect>(operation) && operation.handler !== null) {
                return true;
            }
        }
        return false;
    }
    return false;
}

// An ordinary edge and a failed end write the same enclosing bindings.
export class Routes {
    private readonly source: borrow<Source, source>;
    flags: origins<Flags, source | projection>;
    open: List<Open>;
    private discriminates: Uint32Vector;
    private pending: Uint32Vector;
    private names: IdList<Binding>;
    private failures: Uint32Vector;
    private closing: Id<Binding> | null;

    constructor(source: Source, projection: Projection) {
        this.source = source;
        this.flags = new Flags(source, projection);
        this.open = createList<Open>();
        this.closing = null;
        this.discriminates = zeros(source.code.body.operationCount());
        this.pending = zeros(source.code.body.operationCount());
        this.names = new IdList<Binding>();
        this.failures = zeros(source.code.actionCount());
        for (let i: uint32 = 0; i < source.code.startCount(); i += 1) {
            const start = new Id<Start>(i);
            const site = source.code.start(start).site;
            const waiting = source.code.start(start).waiting;
            if (waiting !== null) {
                const protect = source.code.waiting(waiting).protect;
                const answer = source.code.answer(start);
                if (is<Possible>(answer)) {
                    let to = source.code.route(answer.route).to;
                    while (is<ResumeWaiting>(to)) {
                        to = source.code.route(source.code.waiting(to.waiting).resume).to;
                    }
                    let needs = projection.matters(start);
                    // Install writes the same prepared store after all arms.
                    if (needs && is<Replace>(site) && projection.changes(start).count() === 0) {
                        const first = source.code.route(answer.route).first;
                        if (
                            first !== null &&
                            is<Install>(source.code.action(first).work) &&
                            source.code.action(first).then === null &&
                            projection.changes(first).count() === 0
                        ) {
                            needs = false;
                        }
                    }
                    if (needs || is<Finalizer>(to)) {
                        this.discriminates.replace(protect.position, 1);
                    }
                }
            }
            if (is<FailedEnd>(site)) {
                this.failures.replace(site.action.position, i + 1);
            }
        }
    }

    failure(id: ActionId): StartId {
        const value = this.failures.at(id.position);
        if (value === 0) {
            throw new Error("Missing FailedEnd start");
        }
        return new Id<Start>(value - 1);
    }

    // The binding belongs to one activation of this Protect. A nested
    // finalizer writes its own selector and leaves its parent's alone.
    begin(this: mut<Routes>, frame: mut<Frame>, protect: OperationId): void {
        if (this.source.code.continuations(protect).count < 2) {
            return;
        }
        if (this.discriminates.at(protect.position) === 0 && this.closing === null) {
            let outer = false;
            for (let i: uint32 = 0; i < rowCount(this.open); i += 1) {
                if (rowAt(this.open, i).state !== null) {
                    outer = true;
                }
            }
            if (!outer) {
                return;
            }
        }
        const binding = frame.link.tree.bindings.add(new Binding("waiting"));
        frame.statement(new Variable(binding, null));
        this.names.append(binding);
        this.pending.replace(protect.position, this.names.count());
    }

    name(waiting: WaitingId | null): Id<Binding> | null {
        if (waiting === null) {
            return null;
        }
        const protect = this.source.code.waiting(waiting).protect;
        const index = this.pending.at(protect.position);
        return index === 0 ? null : this.names.at(index - 1);
    }

    prepareCatch(this: mut<Routes>, frame: mut<Frame>): void {
        if (!this.source.form.yields || !canPass(this.source.code)) {
            return;
        }
        const binding = frame.link.tree.bindings.add(new Binding("closing"));
        const value = frame.link.tree.expressions.add(new TruthLiteral(false));
        frame.statement(new Variable(binding, value));
        this.closing = binding;
    }

    pass(frame: mut<Frame>, error: Id<Binding>): void {
        const binding = this.closing;
        if (binding === null) {
            return;
        }
        const test = reference(frame.link.tree, binding);
        const thrown = reference(frame.link.tree, error);
        let inside = new IdList<Statement>();
        inside.append(frame.link.tree.addStatement(new Raise(thrown)));
        const block = frame.link.tree.block(inside);
        frame.statement(new If(test, block, null));
    }

    // This bit describes an escaping error, not the lifetime of a close.
    // An inner failure can have a local handler. A saved failure gets its
    // own decision back when its waiting route actually resumes.
    private delivery(frame: mut<Frame>, route: Route): void {
        const binding = this.closing;
        if (binding === null) {
            return;
        }
        const to = route.to;
        const reason = route.reason;
        let skip = false;
        if (is<Closer>(to)) {
            skip = to.error !== null;
        } else if (is<ClosingBody>(reason)) {
            skip = reason.error !== null;
        } else if (!is<Raising>(reason) && !is<Handler>(to)) {
            return;
        }
        const target = reference(frame.link.tree, binding);
        const value = frame.link.tree.expressions.add(new TruthLiteral(skip));
        const set = frame.link.tree.expressions.add(new Assign(target, value));
        frame.statement(new Evaluate(set));
    }

    private arrive(frame: mut<Frame>, route: RouteId): void {
        let current = route;
        for (;;) {
            const row = this.source.code.route(current);
            const to = row.to;
            if (is<ResumeWaiting>(to)) {
                current = this.source.code.waiting(to.waiting).resume;
                continue;
            }
            this.delivery(frame, row);
            if (is<Finalizer>(to)) {
                const waiting = this.source.code.arrival(current).waiting;
                const binding = this.name(waiting);
                if (binding === null || waiting === null) {
                    return;
                }
                const target = reference(frame.link.tree, binding);
                const value = integer(frame.link.tree, waiting.position);
                const set = frame.link.tree.expressions.add(new Assign(target, value));
                frame.statement(new Evaluate(set));
            }
            return;
        }
    }

    select(frame: mut<Frame>, start: StartId): void {
        const answer = this.source.code.answer(start);
        if (!is<Possible>(answer)) {
            return;
        }
        this.arrive(frame, answer.route);
        const exits = this.source.code.exits(start);
        for (let i: uint32 = 0; i < exits.count; i += 1) {
            const exit = this.source.code.exit(this.source.code.at(exits, i));
            for (let j = rowCount(this.open); j !== 0; j -= 1) {
                const open = rowAt(this.open, j - 1);
                const state = open.state;
                if (state === null || !exit.scope.same(open.scope)) {
                    continue;
                }
                frame.labels.insert(state.position, answer.route.position, 0);
                const target = reference(frame.link.tree, state);
                const value = integer(frame.link.tree, answer.route.position);
                const set = frame.link.tree.expressions.add(new Assign(target, value));
                frame.statement(new Evaluate(set));
                break;
            }
        }
    }
}
