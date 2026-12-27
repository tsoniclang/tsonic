import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type EdgeWay, wayClosed, wayCompleted, wayFailed } from "@core/bodies/edge";
import type { ScopeId } from "@core/storage/marks";
import type { OperationId } from "@core/operations/operation";
import type { Releases } from "@program/targets/releases";
import { Binding } from "../../tree/binding.js";
import { Choice, type Expression, Reference } from "../../tree/expression.js";
import { intrinsicBool } from "../../tree/intrinsic.js";
import { TruthLiteral } from "../../tree/literal.js";
import { Assign, Variable } from "../../tree/statement.js";
import { type ExpressionId, reference, truth } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Flag, type FlagId, type ReleaseStep } from "@core/bodies/release";
import { is, type mut, type uint32 } from "@platform/core";
import { type FlagEdge, ReleaseFlags } from "@program/targets/flags";

// The variables of the flags, and the assignments on their edges.
export class Flags {
    // By flag: its variable, or its field in the frame of a body that waits.
    private names: IdList<Expression>;
    private bindings: IdList<Binding>;
    private plan: ReleaseFlags;
    // What the last operation has to take back.
    private flags: IdList<Flag>;
    private values: IdList<Expression>;

    constructor(source: Source, releases: Releases) {
        this.names = new IdList<Expression>();
        this.bindings = new IdList<Binding>();
        this.flags = new IdList<Flag>();
        this.values = new IdList<Expression>();
        this.plan = new ReleaseFlags(source.code, releases, null);
    }

    readAgain(release: Id<ReleaseStep>): boolean { return this.plan.readAgain(release); }

    // Before anything else is written.
    name(this: mut<Flags>, frame: mut<Frame>): void {
        for (let position: uint32 = 0; position < this.plan.count(); position += 1) {
            const binding = frame.link.tree.bindings.add(new Binding("there"));
            this.bindings.append(binding);
            const type = frame.link.plain(intrinsicBool);
            const no = truth(frame.link.tree, false);
            const known = !this.plan.reads(position) ? null : frame.field("there", type, no);
            const name = known ?? reference(frame.link.tree, binding);
            this.names.append(name);
        }
    }

    // Where the scope begins. In a loop that is once in each round.
    declare(frame: mut<Frame>, source: Source, scope: ScopeId): void {
        for (let next = this.plan.begin(scope); next !== 0; next = this.plan.next(next - 1)) {
            const flag = source.code.facts.flags.at(new Id<Flag>(next - 1));
            const value = frame.link.tree.expressions.add(new TruthLiteral(flag.start));
            const name = this.names.at(next - 1);
            if (!is<Reference>(frame.link.tree.expressions.at(name))) frame.statement(new Assign(name, value));
            else {
                const type = frame.link.plain(intrinsicBool);
                frame.statement(new Variable(this.bindings.at(next - 1), type, value));
            }
        }
    }

    value(flag: FlagId): ExpressionId { return this.names.at(flag.position); }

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
        const target = this.value(edge.flag);
        let value = frame.link.tree.expressions.add(new TruthLiteral(edge.value));
        const unless = edge.unless;
        if (unless !== null) {
            const other = this.value(unless);
            const old = this.value(edge.flag);
            value = frame.link.tree.expressions.add(new Choice(other, old, value));
        }
        frame.statement(new Assign(target, value));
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
            const old = this.value(edge.flag);
            const type = frame.link.plain(intrinsicBool);
            frame.statement(new Variable(binding, type, old));
            this.flags.append(edge.flag);
            this.values.append(reference(frame.link.tree, binding));
        }
        this.on(frame, operation, wayFailed);
        this.on(frame, operation, wayClosed);
    }

    // Takes back what `before` has set, because the operation has neither failed nor been closed.
    restore(this: mut<Flags>, frame: mut<Frame>): void {
        for (let position = this.flags.count(); position > 0; position -= 1) {
            const target = this.value(this.flags.at(position - 1));
            frame.statement(new Assign(target, this.values.at(position - 1)));
        }
        this.flags.clear();
        this.values.clear();
    }

    completed(this: mut<Flags>, frame: mut<Frame>, operation: OperationId): void {
        this.restore(frame);
        this.on(frame, operation, wayCompleted);
    }
}
