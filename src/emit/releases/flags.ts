import { IdList } from "@base/identity/list";
import { Edge, type EdgeWay, wayCompleted } from "@core/bodies/edge";
import type { ActionId, FlagChange, FlagId } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { Possible, type StartId } from "@core/bodies/ways";
import type { ScopeId } from "@core/storage/marks";
import type { OperationId } from "@core/operations/operation";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Projection } from "@program/targets/control/releases";
import { Binding } from "../../tree/binding.js";
import { Choice, type Expression, Reference } from "../../tree/expression.js";
import { intrinsicBool } from "../../tree/intrinsic.js";
import { TruthLiteral } from "../../tree/literal.js";
import { Assign, Variable } from "../../tree/statement.js";
import { type ExpressionId, reference, truth } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

export class Flags {
    private names: IdList<Expression>;
    private bindings: IdList<Binding>;
    readonly code: borrow<Verified, code>;
    readonly projection: borrow<Projection, projection>;

    constructor(code: Verified, projection: Projection) {
        this.names = new IdList<Expression>();
        this.bindings = new IdList<Binding>();
        this.code = code;
        this.projection = projection;
    }

    name(this: mut<Flags>, frame: mut<Frame>): void {
        const flags = this.code.flags();
        for (let i: uint32 = 0; i < flags.count; i += 1) {
            const id = this.code.at(flags, i);
            const binding = frame.link.tree.bindings.add(new Binding("there"));
            this.bindings.append(binding);
            const type = frame.link.plain(intrinsicBool);
            const no = truth(frame.link.tree, false);
            const field = this.projection.reads(id) ? frame.field("there", type, no) : null;
            this.names.append(field ?? reference(frame.link.tree, binding));
        }
    }

    declare(frame: mut<Frame>, scope: ScopeId): void {
        const flags = this.projection.flags(scope);
        for (let i: uint32 = 0; i < flags.count(); i += 1) {
            const id = flags.at(i);
            const flag = this.code.flag(id);
            const value = frame.link.tree.expressions.add(new TruthLiteral(flag.start));
            const name = this.value(id);
            if (!is<Reference>(frame.link.tree.expressions.at(name))) frame.statement(new Assign(name, value));
            else {
                const type = frame.link.plain(intrinsicBool);
                frame.statement(new Variable(this.bindings.at(id.position), type, value));
            }
        }
    }

    value(flag: FlagId): ExpressionId { return this.names.at(flag.position); }

    on(frame: mut<Frame>, operation: OperationId, way: EdgeWay): void {
        const starts = this.code.starts(operation);
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const id = this.code.at(starts, i);
            const site = this.code.start(id).site;
            if (!is<Edge>(site) || !site.way.same(way) || !is<Possible>(this.code.answer(id))) continue;
            return this.apply(frame, id);
        }
    }

    completed(frame: mut<Frame>, operation: OperationId): void { this.on(frame, operation, wayCompleted); }

    apply(frame: mut<Frame>, at: StartId | ActionId): void {
        const changes = this.projection.changes(at);
        for (let i: uint32 = 0; i < changes.count(); i += 1) this.set(frame, this.code.change(changes.at(i)));
    }

    private set(frame: mut<Frame>, change: FlagChange): void {
        const target = this.value(change.flag);
        let value = frame.link.tree.expressions.add(new TruthLiteral(change.value));
        const unless = change.unless;
        if (unless !== null) {
            const other = this.value(unless);
            value = frame.link.tree.expressions.add(new Choice(other, target, value));
        }
        frame.statement(new Assign(target, value));
    }
}
