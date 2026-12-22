import type { Arena } from "../base/arena.js";
import { IdList } from "../base/id-list.js";
import { Id } from "../base/id.js";
import { Table } from "../base/table.js";
import { builtError, BuiltInTarget, type Target } from "../core/call.js";
import { type Constant, type ConstantId, ScalarConstant } from "../core/constant.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import type { Field } from "../core/layout.js";
import { type Origin, roleReceiver, roleTransfer } from "../core/origin.js";
import { chargePublication } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, is, move, type borrow, type mut, type uint32 } from "../platform/core.js";
import { Locations, type Sites } from "../instances/checks.js";
import type { Headers } from "../signatures/completed.js";
import type { ModuleKey } from "../source/project.js";
import { Span } from "../source/span.js";
import { Binary, Call, Construct, Index, Member } from "../syntax/expression.js";
import { Assignment, Evaluation, Local, Uninitialized } from "../syntax/statement.js";
import type { Node, NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import { ungroup } from "../typing/calls.js";
import type { TypeId } from "../types/type-rows.js";
import type { Duty, Evidence, LoanPosition, OriginPromise } from "../verify/evidence.js";
import type { Demand } from "./demand.js";
import { Module, Site } from "./boundary.js";

export function sites(syntax: Syntax, modules: mut<Table<ModuleKey, Module>>, reports: mut<Reports>): Table<Node, Site> | null {
    if (!syntax.admitPass(chargePublication, reports)) return null;
    let rows = new Table<Node, Site>();
    for (let i: uint32 = 0; i < syntax.fileCount(); i += 1) {
        const file = syntax.file(i);
        const unit = file.parsed.unit();
        const key = unit.key();
        modules.append(new Module(key.instance, key.module, unit.diagnosticPath()));
        const module = new Id<ModuleKey>(i);
        const end = file.end();
        for (let n = file.start; n < end; n += 1) {
            const span = syntax.span(new Id<Node>(n));
            rows.append(new Site(module, span.start(), span.end()));
        }
    }
    return move(rows);
}

// Recover written spans only when a delayed check produces a finding.
export class DimensionSites implements Sites {
    private readonly syntax: borrow<Syntax, syntax>;

    constructor(syntax: Syntax) { this.syntax = syntax; }

    index(origin: Origin): Locations {
        const node = origin.node;
        const data = this.syntax.production(node);
        if (!is<Index>(data)) throw new Error("Expected an indexed expression");
        const index = ungroup(this.syntax, data.index.of(node));
        const base = ungroup(this.syntax, data.receiver.of(node));
        return new Locations(this.syntax.span(index), this.syntax.span(base));
    }

    shift(origin: Origin): Locations {
        const statement = this.syntax.production(origin.node);
        const node = is<Evaluation>(statement) ? statement.expression.of(origin.node) : origin.node;
        const operation = this.syntax.production(node);
        if (is<Assignment>(operation)) {
            return new Locations(this.syntax.span(operation.value.of(node)), this.syntax.span(operation.target.of(node)));
        }
        if (!is<Binary>(operation)) throw new Error("Expected a shift expression");
        return new Locations(this.syntax.span(operation.right.of(node)), this.syntax.span(operation.left.of(node)));
    }

    array(origin: Origin): Span {
        const node = origin.node;
        const data = this.syntax.production(node);
        if (!is<Construct>(data)) throw new Error("Expected an array construction");
        return this.syntax.span(node);
    }
}

export class BodyEvidence implements Evidence {
    private readonly syntax: borrow<Syntax, syntax>;
    private readonly constants: borrow<Arena<Constant>, constants>;
    private readonly headers: borrow<Headers, headers>;
    private readonly demand: borrow<Demand, demand>;
    private readonly self: InstanceId;
    private readonly finishing: boolean;
    private readonly releasing: boolean;
    private readonly definition: Span;

    constructor(syntax: Syntax, constants: Arena<Constant>, demand: Demand, headers: Headers, self: InstanceId) {
        const declaration = demand.at(self.position);
        this.headers = headers;
        this.demand = demand;
        this.self = self;
        this.finishing = demand.layouts.terminal(declaration);
        this.releasing = demand.layouts.hooked(declaration);
        this.definition = demand.layouts.definition(declaration);
        this.syntax = syntax;
        this.constants = constants;
    }

    private operand(origin: Origin): NodeId {
        if (!origin.role.same(roleTransfer)) return origin.node;
        const call = this.syntax.production(origin.node);
        if (!is<Call>(call)) throw new Error("Missing explicit transfer");
        return ungroup(this.syntax, this.syntax.child(origin.node, call.inputs.first));
    }

    span(origin: Origin): Span {
        const span = this.syntax.span(this.operand(origin));
        return new Span(span.key(), origin.start(span.start(), span.end()), span.end());
    }

    private projection(origin: Origin, depth: uint32 | null): Span {
        let node = this.operand(origin);
        const written = this.syntax.production(node);
        if (is<Assignment>(written)) node = written.target.of(node);
        let names = new IdList<Node>();
        while (true) {
            node = ungroup(this.syntax, node);
            const part = this.syntax.production(node);
            if (!is<Member>(part)) break;
            if (depth !== null) names.append(part.name.of(node));
            node = part.receiver.of(node);
        }
        if (depth === null) return node.same(origin.node) ? this.span(origin) : this.syntax.span(node);
        if (depth >= names.count()) return this.span(origin);
        return this.syntax.span(names.at(names.count() - 1 - depth));
    }

    filled(origin: Origin): Span {
        return origin.role.same(roleTransfer) ? this.syntax.span(origin.node) : this.span(origin);
    }
    root(origin: Origin): Span { return this.projection(origin, null); }
    member(origin: Origin, depth: uint32): Span { return this.projection(origin, depth); }

    method(origin: Origin): Span | null {
        return origin.role.same(roleReceiver) ? this.demand.method(origin.node) : null;
    }

    declaration(name: Origin): Span {
        // Local names are the first child in preorder. Parameter origins already cover the parameter.
        if (name.node.position === 0) return this.span(name);
        const previous = new Id<Node>(name.node.position - 1);
        const data = this.syntax.production(previous);
        if (is<Local>(data) && data.name.of(previous).same(name.node)) return this.syntax.span(previous);
        if (is<Uninitialized>(data) && data.name.of(previous).same(name.node)) return this.syntax.span(previous);
        return this.span(name);
    }

    truth(constant: ConstantId): boolean {
        const row = this.constants.at(constant);
        if (!is<ScalarConstant>(row)) throw new Error("Non-scalar constant test");
        const value = row.value.booleanValue();
        if (value === null) throw new Error("Non-Boolean constant test");
        return value;
    }

    index(constant: ConstantId): uint32 {
        const row = this.constants.at(constant);
        if (!is<ScalarConstant>(row)) throw new Error("Non-scalar index");
        return row.value.bits.low;
    }

    loanCount(type: TypeId): uint32 { return this.demand.promises.loans.count(type); }

    loan(type: TypeId, position: uint32): LoanPosition {
        return this.demand.promises.loans.at(type).at(position, this.demand.layouts);
    }

    loanField(type: TypeId, position: uint32, depth: uint32): uint32 {
        return this.demand.promises.loans.at(type).field(position, depth);
    }

    promiseCount(target: Target, callee: TypeId | null): uint32 {
        if (is<Id<InstanceKey>>(target)) return this.demand.promises.count(target);
        if (is<BuiltInTarget>(target) && target.operation.same(builtError)) return 0;
        throw new Error("Unresolved call in a direct body");
    }

    promise(target: Target, callee: TypeId | null, position: uint32): OriginPromise {
        if (is<Id<InstanceKey>>(target)) return this.demand.promises.at(target, position);
        throw new Error("Unresolved call in a direct body");
    }

    ownPromiseCount(): uint32 { return this.demand.promises.count(this.self); }
    ownPromise(position: uint32): OriginPromise { return this.demand.promises.at(this.self, position); }

    terminal(): boolean { return this.finishing; }
    hook(): boolean { return this.releasing; }
    routine(): Span { return this.definition; }

    // An error only takes over its text.
    replaces(target: Target, input: uint32): boolean {
        if (is<BuiltInTarget>(target) && target.operation.same(builtError)) return false;
        throw new Error("Unresolved call in a direct body");
    }

    duty(type: TypeId): Duty { return this.demand.layouts.duty(this.headers, type); }
    fieldCount(type: TypeId): uint32 { return this.demand.layouts.fieldCount(this.headers, type); }
    field(type: TypeId, position: uint32): Field { return this.demand.layouts.field(this.headers, type, position); }
}
