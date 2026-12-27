import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Edge, type EdgeWay, wayCompleted } from "@core/bodies/edge";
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
import { type ActionId, type Flag, type FlagChange, type FlagId } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { Possible, type StartId } from "@core/bodies/ways";
import type { Projection } from "@program/targets/control/releases";
import { type borrow, is, type mut, type uint32 } from "@platform/core";

// Read changes at their original start or action. Projection has already
// put the guarded assignments before the unconditional ones.
export class Flags {
    private readonly code: borrow<Verified, code>;
    private readonly projection: borrow<Projection, projection>;
    private bindings: IdList<Binding>;
    private flags: IdList<Flag>;
    private values: IdList<Expression>;

    constructor(code: Verified, projection: Projection) {
        this.code = code;
        this.projection = projection;
        this.bindings = new IdList<Binding>();
        this.flags = new IdList<Flag>();
        this.values = new IdList<Expression>();
    }

    name(this: mut<Flags>, frame: mut<Frame>): void {
        for (let i: uint32 = 0; i < this.code.flagCount(); i += 1) {
            this.bindings.append(frame.link.tree.bindings.add(new Binding("flag")));
        }
    }

    declare(frame: mut<Frame>, source: Source, scope: ScopeId): void {
        const flags: borrow<IdList<Flag>> = this.projection.flags(scope);
        for (let i: uint32 = 0; i < flags.count(); i += 1) {
            const id = flags.at(i);
            const value = frame.link.tree.expressions.add(new TruthLiteral(source.code.flag(id).start));
            frame.statement(new Variable(this.bindings.at(id.position), value));
        }
    }

    value(tree: mut<Tree>, flag: FlagId): ExpressionId { return reference(tree, this.bindings.at(flag.position)); }

    on(frame: mut<Frame>, operation: OperationId, way: EdgeWay): void {
        const starts = this.code.starts(operation);
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const id = this.code.at(starts, i);
            const site = this.code.start(id).site;
            if (!is<Edge>(site) || !site.way.same(way) || !is<Possible>(this.code.answer(id))) continue;
            this.apply(frame, id);
            return;
        }
    }

    apply(frame: mut<Frame>, at: StartId | ActionId): void {
        const changes: borrow<IdList<FlagChange>> = this.projection.changes(at);
        for (let i: uint32 = 0; i < changes.count(); i += 1) this.set(frame, this.code.change(changes.at(i)));
    }

    before(this: mut<Flags>, frame: mut<Frame>, start: StartId): void {
        const changes: borrow<IdList<FlagChange>> = this.projection.changes(start);
        for (let i: uint32 = 0; i < changes.count(); i += 1) {
            const flag = this.code.change(changes.at(i)).flag;
            const binding = frame.link.tree.bindings.add(new Binding(null));
            const old = this.value(frame.link.tree, flag);
            frame.statement(new Constant(binding, old));
            this.flags.append(flag);
            this.values.append(reference(frame.link.tree, binding));
        }
        this.apply(frame, start);
    }

    private set(frame: mut<Frame>, edge: FlagChange): void {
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
