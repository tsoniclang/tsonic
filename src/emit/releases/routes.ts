import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type ActionId, FailedEnd, Finalizer, Possible, ResumeWaiting, type RouteId, type Start, type StartId, type WaitingId } from "@core/bodies/release";
import type { OperationId } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type origins, type uint32 } from "@platform/core";
import { createList, type List, rowAt, rowCount } from "@platform/list";
import type { Projection } from "@program/targets/control/releases";
import { Binding } from "../../tree/binding.js";
import { Assign } from "../../tree/expression.js";
import { Evaluate, Variable } from "../../tree/statement.js";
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

// An ordinary edge and a failed end write the same enclosing bindings.
export class Routes {
    private readonly source: borrow<Source, source>;
    flags: origins<Flags, source | projection>;
    open: List<Open>;
    private pending: Uint32Vector;
    private names: IdList<Binding>;
    private failures: Uint32Vector;

    constructor(source: Source, projection: Projection) {
        this.source = source;
        this.flags = new Flags(source, projection);
        this.open = createList<Open>();
        this.pending = zeros(source.code.body.operationCount());
        this.names = new IdList<Binding>();
        this.failures = zeros(source.code.actionCount());
        for (let i: uint32 = 0; i < source.code.startCount(); i += 1) {
            const site = source.code.start(new Id<Start>(i)).site;
            if (is<FailedEnd>(site)) this.failures.replace(site.action.position, i + 1);
        }
    }

    failure(id: ActionId): StartId {
        const value = this.failures.at(id.position);
        if (value === 0) throw new Error("Missing FailedEnd start");
        return new Id<Start>(value - 1);
    }

    // The binding belongs to one activation of this Protect. A nested
    // finalizer writes its own selector and leaves its parent's alone.
    begin(this: mut<Routes>, frame: mut<Frame>, protect: OperationId): void {
        if (this.source.code.continuations(protect).count < 2) return;
        const binding = frame.link.tree.bindings.add(new Binding("waiting"));
        frame.statement(new Variable(binding, null));
        this.names.append(binding);
        this.pending.replace(protect.position, this.names.count());
    }

    name(waiting: WaitingId | null): Id<Binding> | null {
        if (waiting === null) return null;
        const protect = this.source.code.waiting(waiting).protect;
        const index = this.pending.at(protect.position);
        return index === 0 ? null : this.names.at(index - 1);
    }

    private arrive(frame: mut<Frame>, route: RouteId): void {
        let current = route;
        for (;;) {
            const to = this.source.code.route(current).to;
            if (is<ResumeWaiting>(to)) {
                current = this.source.code.waiting(to.waiting).resume;
                continue;
            }
            if (is<Finalizer>(to)) {
                const waiting = this.source.code.arrival(current).waiting;
                const binding = this.name(waiting);
                if (binding === null || waiting === null) return;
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
        if (!is<Possible>(answer)) return;
        this.arrive(frame, answer.route);
        const exits = this.source.code.exits(start);
        for (let i: uint32 = 0; i < exits.count; i += 1) {
            const exit = this.source.code.exit(this.source.code.at(exits, i));
            for (let j = rowCount(this.open); j !== 0; j -= 1) {
                const open = rowAt(this.open, j - 1);
                const state = open.state;
                if (state === null || !exit.scope.same(open.scope)) continue;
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
