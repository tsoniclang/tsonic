import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type EdgeWay, wayClosed, wayCompleted, wayFailed } from "@core/bodies/edge";
import type { ScopeId } from "@core/storage/marks";
import type { OperationId } from "@core/operations/operation";
import { Binding } from "../../tree/binding.js";
import { Assign, Choice, type Expression } from "../../tree/expression.js";
import { TruthLiteral } from "../../tree/literal.js";
import { Constant, Evaluate, Variable } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { type ExpressionId, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Flag, type FlagId, type ReleaseStep, Release } from "@core/bodies/release";
import { is, move, type mut, type uint32 } from "@platform/core";
import { type FlagEdge, ReleaseFlags } from "@program/targets/flags";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";

// JavaScript closes the dedicated iterator. No generated release reads its guard.
function omitted(source: Source): Uint32Vector | null {
    if (!source.form.waits) return null;
    let result = zeros(source.code.facts.releases.count());
    for (let position: uint32 = 0; position < result.count(); position += 1) {
        const id = new Id<ReleaseStep>(position);
        if (!source.releases.does(id)) continue;
        const step = source.code.facts.releases.at(id);
        if (is<Release>(step) && source.iterator(step.place)) result.replace(position, 1);
    }
    return move(result);
}

// The variables of the flags, and the assignments on their edges.
export class Flags {
    private bindings: IdList<Binding>;
    private plan: ReleaseFlags;
    // What the last operation has to take back.
    private flags: IdList<Flag>;
    private values: IdList<Expression>;

    constructor(source: Source) {
        this.bindings = new IdList<Binding>();
        this.flags = new IdList<Flag>();
        this.values = new IdList<Expression>();
        this.plan = new ReleaseFlags(source.code, source.releases, omitted(source));
    }

    readAgain(release: Id<ReleaseStep>): boolean { return this.plan.readAgain(release); }

    // Before anything else is written.
    name(this: mut<Flags>, frame: mut<Frame>): void {
        for (let position: uint32 = 0; position < this.plan.count(); position += 1) {
            this.bindings.append(frame.link.tree.bindings.add(new Binding("flag")));
        }
    }

    // Where the scope begins. In a loop that is once in each round.
    declare(frame: mut<Frame>, source: Source, scope: ScopeId): void {
        for (let next = this.plan.begin(scope); next !== 0; next = this.plan.next(next - 1)) {
            const flag = source.code.facts.flags.at(new Id<Flag>(next - 1));
            const value = frame.link.tree.expressions.add(new TruthLiteral(flag.start));
            frame.statement(new Variable(this.bindings.at(next - 1), value));
        }
    }

    value(tree: mut<Tree>, flag: FlagId): ExpressionId { return reference(tree, this.bindings.at(flag.position)); }

    // The assignments for one way out of the operation.
    on(frame: mut<Frame>, operation: OperationId, way: EdgeWay): void {
        this.change(frame, operation, way, true);
        this.change(frame, operation, way, false);
    }

    // The changes with a condition come first, because they need the old value of the other flag.
    private change(frame: mut<Frame>, operation: OperationId, way: EdgeWay, conditional: boolean): void {
        let link = this.plan.changes(operation);
        while (link !== 0) {
            const edge = this.plan.edge(link - 1);
            link = edge.next;
            if (edge.way.same(way) && (edge.unless !== null) === conditional) this.set(frame, edge);
        }
    }

    private set(frame: mut<Frame>, edge: FlagEdge): void {
        const target = this.value(frame.link.tree, edge.flag);
        let value = frame.link.tree.expressions.add(new TruthLiteral(edge.value));
        const unless = edge.unless;
        if (unless !== null) {
            const other = this.value(frame.link.tree, unless);
            const old = this.value(frame.link.tree, edge.flag);
            value = frame.link.tree.expressions.add(new Choice(other, old, value));
        }
        const row = frame.link.tree.expressions.add(new Assign(target, value));
        frame.statement(new Evaluate(row));
    }

    // Before an operation that can fail or be closed. The old values are kept for `completed`.
    before(this: mut<Flags>, frame: mut<Frame>, operation: OperationId): void {
        this.flags.clear();
        this.values.clear();
        let link = this.plan.changes(operation);
        while (link !== 0) {
            const edge = this.plan.edge(link - 1);
            link = edge.next;
            if (!edge.way.same(wayFailed) && !edge.way.same(wayClosed)) continue;
            const binding = frame.link.tree.bindings.add(new Binding(null));
            const old = this.value(frame.link.tree, edge.flag);
            frame.statement(new Constant(binding, old));
            this.flags.append(edge.flag);
            this.values.append(reference(frame.link.tree, binding));
        }
        this.on(frame, operation, wayFailed);
        this.on(frame, operation, wayClosed);
    }

    // Takes back what `before` has set, because the operation has neither failed nor been closed.
    restore(this: mut<Flags>, frame: mut<Frame>): void {
        for (let position = this.flags.count(); position > 0; position -= 1) {
            const target = this.value(frame.link.tree, this.flags.at(position - 1));
            const row = frame.link.tree.expressions.add(new Assign(target, this.values.at(position - 1)));
            frame.statement(new Evaluate(row));
        }
        this.flags.clear();
        this.values.clear();
    }

    completed(this: mut<Flags>, frame: mut<Frame>, operation: OperationId): void {
        this.restore(frame);
        this.on(frame, operation, wayCompleted);
    }
}
