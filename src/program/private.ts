import { Id } from "../base/id.js";
import type { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error, move, type mut, type owned, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/completed.js";
import type { NodeId } from "../syntax/node.js";
import type { Bounds } from "../typing/bounds.js";
import { Activations } from "./activations.js";
import type { Bodies } from "./bodies.js";
import type { Demand } from "./demand.js";
import type { Initializers } from "./initializers.js";
import type { ProgramRows } from "./program.js";
import { type Applied, Requests } from "./requests.js";
import { generic, type Source } from "./translation.js";

// The value of one local or request of a function.
export class Asked {
    readonly owner: DeclarationId;
    readonly node: NodeId;
    readonly source: Source;

    constructor(owner: DeclarationId, node: NodeId, source: owned<Source>) {
        this.owner = owner;
        this.node = node;
        this.source = move(source);
    }
}

// What the roots of a group can reach, as far as it is checked.
export class Reached {
    readonly constants: IdList<Declaration>;
    readonly helpers: IdList<Declaration>;
    // Whether a generic function among them has requests of its own.
    readonly applied: boolean;

    constructor(constants: owned<IdList<Declaration>>, helpers: owned<IdList<Declaration>>, applied: boolean) {
        this.constants = move(constants);
        this.helpers = move(helpers);
        this.applied = applied;
    }
}

// The roots of one private group. The module constants keep their positions, the operands follow, then the question.
export class PrivateGroup {
    private readonly inputs: borrow<Initializers, inputs>;
    private readonly reached: borrow<Reached, reached>;
    private readonly asked: borrow<Asked | null, asked>;
    private roots: PairIndex;
    private operands: Requests;
    private sites: PairIndex;

    constructor(inputs: Initializers, reached: Reached, asked: Asked | null) {
        this.inputs = inputs;
        this.reached = reached;
        this.asked = asked;
        this.roots = new PairIndex();
        this.operands = new Requests(inputs.count());
        this.sites = new PairIndex();
    }

    count(): uint32 { return this.inputs.count(); }
    end(): uint32 { return this.operands.end(); }
    position(node: NodeId, group: uint32): uint32 | null { return this.sites.lookup(node.position, group); }
    refused(id: DeclarationId): boolean { return this.inputs.refused(id); }
    // The request whose code gives the value of this one.
    whole(position: uint32): uint32 { return position < this.count() ? this.inputs.whole(position) : position; }
    caller(site: NodeId): NodeId | null { return this.operands.caller(site); }

    application(position: uint32): Applied | null {
        return position < this.count() || position === this.end() ? null : this.operands.at(position).application;
    }

    at(position: uint32): DeclarationId {
        if (position < this.count()) return this.inputs.at(position);
        const asked: borrow<Asked | null> = this.asked;
        if (position === this.end() && asked !== null) return asked.owner;
        return this.operands.at(position).owner;
    }

    site(bindings: Bindings, position: uint32): NodeId {
        if (position < this.count()) return bindings.nameNode(this.at(position));
        const asked: borrow<Asked | null> = this.asked;
        if (position === this.end() && asked !== null) return asked.node;
        return this.operands.at(position).site;
    }

    // Nothing has asked for this constant.
    idle(position: uint32): boolean { return position < this.count() && !this.inputs.has(this.at(position)); }

    // Null for a constant that is not in this group.
    root(position: uint32): InstanceId | null {
        if (position >= this.count() && position < this.end()) return this.operands.at(position).root;
        const root = this.roots.lookup(position < this.count() ? position : this.count(), 0);
        return root === null ? null : new Id<InstanceKey>(root);
    }

    checked(position: uint32, bounds: Bounds, reports: mut<Reports>): boolean {
        if (position >= this.count() || this.inputs.whole(position) !== position) return true;
        const id = this.at(position);
        return !this.inputs.has(id) || bounds.check(this.inputs.source(id).rows(), reports);
    }

    // All roots come before the first callee.
    private reserve(this: mut<PrivateGroup>, headers: Headers, group: mut<Demand>): void {
        const constants: borrow<IdList<Declaration>> = this.reached.constants;
        for (let i: uint32 = 0; i < constants.count(); i += 1) {
            const id = constants.at(i);
            const position = headers.module(id);
            if (position === null) throw new Error("Constant without a number");
            const root = group.fragment(id, this.inputs.source(id).result());
            this.roots.insert(position, 0, root.position);
        }
        const asked: borrow<Asked | null> = this.asked;
        if (asked === null) return;
        const root = group.fragment(asked.owner, asked.source.result());
        const position = this.count();
        this.roots.insert(position, 0, root.position);
    }

    private collect(this: mut<PrivateGroup>, headers: mut<Headers>, bodies: mut<Bodies>, group: mut<Demand>,
        reports: mut<Reports>): boolean {
        let operands = new Requests(this.count());
        let keys = new Activations();
        const applied = this.reached.applied;
        const constants: borrow<IdList<Declaration>> = this.reached.constants;
        for (let i: uint32 = 0; i < constants.count(); i += 1) {
            const id = constants.at(i);
            const source: borrow<Source> = this.inputs.source(id);
            operands.collect(headers, group, id, source.rows());
            if (applied && !keys.read(headers, source.rows(), null, group.bindings, reports)) return false;
        }
        const asked: borrow<Asked | null> = this.asked;
        if (asked !== null) {
            operands.collect(headers, group, asked.owner, asked.source.rows());
            if (applied && !keys.read(headers, asked.source.rows(), null, group.bindings, reports)) return false;
        }
        const helpers: borrow<IdList<Declaration>> = this.reached.helpers;
        for (let i: uint32 = 0; i < helpers.count(); i += 1) {
            const id = helpers.at(i);
            // The proof of a generic function keeps its requests. An application asks for them.
            if (generic(group.bindings, headers, id)) continue;
            const source: borrow<Source> = bodies.source(id);
            operands.collect(headers, group, id, source.rows());
            if (applied && !keys.read(headers, source.rows(), null, group.bindings, reports)) return false;
        }
        if (!bodies.expand(headers, group, operands, keys, reports)) return false;
        this.operands = move(operands);
        return true;
    }

    // All request ids precede the first callee.
    verify(this: mut<PrivateGroup>, headers: mut<Headers>, bodies: mut<Bodies>, group: mut<Demand>, rows: mut<ProgramRows>,
        reports: mut<Reports>): boolean {
        bodies.begin();
        this.reserve(headers, group);
        if (!this.collect(headers, bodies, group, reports)) return false;
        if (group.count() === 0) return true;
        const constants: borrow<IdList<Declaration>> = this.reached.constants;
        for (let i: uint32 = 0; i < constants.count(); i += 1) {
            if (!bodies.fragment(headers, group, this.inputs.source(constants.at(i)), rows, reports)) return false;
        }
        const asked: borrow<Asked | null> = this.asked;
        if (asked !== null && !bodies.fragment(headers, group, asked.source, rows, reports)) return false;
        return this.lower(headers, bodies, group, rows, reports) && bodies.verifyRequests(headers, group, rows, reports);
    }

    private lower(this: mut<PrivateGroup>, headers: mut<Headers>, bodies: mut<Bodies>, group: mut<Demand>, rows: mut<ProgramRows>,
        reports: mut<Reports>): boolean {
        const asked: borrow<Asked | null> = this.asked;
        for (let i = this.count(); i < this.end(); i += 1) {
            const input = this.operands.at(i);
            const applied = input.application;
            if (applied !== null) {
                this.sites.insert(input.site.position, applied.first + 1, i);
                if (!bodies.appliedOperand(headers, group, input, rows, reports)) return false;
                continue;
            }
            this.sites.insert(input.site.position, 0, i);
            const first = group.arrows.count();
            // An owner that is neither a constant nor the question is a function whose source is checked.
            const owner = input.owner;
            const body = this.inputs.has(owner)
                ? input.lower(headers, group, this.inputs.source(owner).rows(), rows.constants, reports)
                : asked !== null && asked.owner.same(owner)
                    ? input.lower(headers, group, asked.source.rows(), rows.constants, reports)
                    : input.lower(headers, group, bodies.source(owner).rows(), rows.constants, reports);
            if (body === null) return false;
            bodies.operand(first, move(body));
        }
        return true;
    }
}
