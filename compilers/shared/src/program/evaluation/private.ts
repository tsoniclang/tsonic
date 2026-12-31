import type { TypeId } from "../../types/rows/type-rows.js";
import type { Span } from "../../source/span.js";
import { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { InstanceId, InstanceKey } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import {
    type borrow,
    Error,
    move,
    type mut,
    type owned,
    type uint32,
    type ImplicitlyCopyable,
} from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { Activations } from "../search/activations.js";
import { type Bodies, OperandSource } from "../search/bodies.js";
import type { Demand } from "../applications/demand.js";
import type { Initializers } from "../templates/initializers.js";
import type { ProgramRows } from "../rows/program.js";
import { type Applied, AppliedRequests, placeOf, Requests, Texts } from "../templates/requests.js";
import { generic, type Source } from "../applications/translation.js";
import { hasApplication, type Waiting } from "../search/waiting.js";

export class EvaluationRoot implements ImplicitlyCopyable {
    readonly instance: InstanceId;
    readonly operand: boolean;

    constructor(instance: InstanceId, operand: boolean) {
        this.instance = instance;
        this.operand = operand;
    }
}

// The value of one local or request of a function.
export class Asked {
    readonly owner: DeclarationId;
    readonly node: NodeId;
    readonly source: Source;

    readonly use: Span | null;

    constructor(owner: DeclarationId, node: NodeId, source: owned<Source>, use: Span | null) {
        this.use = use;
        this.owner = owner;
        this.node = node;
        this.source = move(source);
    }
}

// What a private group follows: only the calls, or also what the claims of threads ask for, as the program does.
class GroupExtent implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: GroupExtent): boolean {
        return this.label === other.label;
    }
}

export type { GroupExtent };

export const groupOnlyCalls = new GroupExtent("OnlyCalls");
export const groupCallsAndClaims = new GroupExtent("CallsAndClaims");

// What the roots of a group can reach, as far as it is checked.
export class Reached {
    readonly constants: IdList<Declaration>;
    readonly helpers: IdList<Declaration>;
    // Whether an application of a generic function can ask for a value.
    readonly applied: boolean;
    // The places of `code` whose texts the group computes.
    readonly waiting: List<Waiting>;
    readonly extent: GroupExtent;

    constructor(
        constants: owned<IdList<Declaration>>,
        helpers: owned<IdList<Declaration>>,
        applied: boolean,
        waiting: owned<List<Waiting>>,
        extent: owned<GroupExtent>,
    ) {
        this.constants = move(constants);
        this.helpers = move(helpers);
        this.applied = applied || hasApplication(waiting);
        this.waiting = move(waiting);
        this.extent = move(extent);
    }
}

// Whether a generic function among them has requests of its own.
export function requestsIn(bindings: Bindings, headers: Headers, helpers: IdList<Declaration>): boolean {
    for (let i: uint32 = 0; i < helpers.count(); i += 1) {
        const id = helpers.at(i);
        if (bindings.hasRequests(id) && generic(bindings, headers, id)) {
            return true;
        }
    }
    return false;
}

// The roots of one private group. The module constants keep their positions, the operands follow with the texts of `code`, then
// the question.
export class PrivateGroup {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly inputs: borrow<Initializers, inputs>;
    private readonly reached: borrow<Reached, reached>;
    private readonly asked: borrow<Asked | null, asked>;
    private roots: PairIndex;
    private operands: Requests;
    private applied: AppliedRequests;
    private texts: Texts;

    constructor(bindings: Bindings, inputs: Initializers, reached: Reached, asked: Asked | null) {
        this.bindings = bindings;
        this.inputs = inputs;
        this.reached = reached;
        this.asked = asked;
        this.roots = new PairIndex();
        this.operands = new Requests(inputs.count());
        this.applied = new AppliedRequests(inputs.count());
        this.texts = new Texts();
    }

    count(): uint32 {
        return this.inputs.count();
    }
    end(): uint32 {
        return this.applied.end();
    }
    // The position of a text by its number in the round, and whether a position is that of a text.
    text(number: uint32): uint32 {
        return this.texts.at(number);
    }
    textCount(): uint32 {
        return this.texts.count();
    }
    isText(position: uint32): boolean {
        return position >= this.count() && this.texts.has(position);
    }
    refused(id: DeclarationId): boolean {
        return this.inputs.refused(id);
    }
    has(id: DeclarationId): boolean {
        return this.inputs.has(id);
    }
    // The request whose code gives the value of this one.
    whole(position: uint32): uint32 {
        return position < this.count() ? this.inputs.whole(position) : position;
    }
    // Whether this is a `comptime` that has one value, whoever asks: in an initializer or in a function that is not generic.
    single(position: uint32): boolean {
        return position >= this.count() && position < this.operands.end() && !this.isText(position);
    }
    caller(site: NodeId): NodeId | null {
        return this.operands.caller(site);
    }

    calculation(position: uint32): TypeId | null {
        return position < this.operands.end() || position === this.end() ? null : this.applied.at(position).term;
    }

    application(position: uint32): Applied | null {
        return position < this.operands.end() || position === this.end() ? null : this.applied.at(position).application;
    }

    use(position: uint32): Span | null {
        const asked: borrow<Asked | null> = this.asked;
        return position === this.end() && asked !== null ? asked.use : null;
    }

    at(position: uint32): DeclarationId {
        if (position < this.count()) {
            return this.inputs.at(position);
        }
        const asked: borrow<Asked | null> = this.asked;
        if (position === this.end() && asked !== null) {
            return asked.owner;
        }
        return position < this.operands.end()
            ? this.operands.at(position).origin.owner
            : this.applied.at(position).application.key.declaration();
    }

    site(bindings: Bindings, position: uint32): NodeId {
        if (position < this.count()) {
            return bindings.nameNode(this.at(position));
        }
        const asked: borrow<Asked | null> = this.asked;
        if (position === this.end() && asked !== null) {
            return asked.node;
        }
        return position < this.operands.end() ? this.operands.at(position).site : this.applied.at(position).site;
    }

    // Nothing has asked for this constant.
    idle(position: uint32): boolean {
        return position < this.count() && !this.inputs.has(this.at(position));
    }

    // Null for a constant that is not in this group.
    root(position: uint32): InstanceId | null {
        if (position >= this.count() && position < this.operands.end()) {
            return this.operands.at(position).root;
        }
        if (position >= this.operands.end() && position < this.end()) {
            return this.applied.at(position).root;
        }
        const root = this.roots.lookup(position < this.count() ? position : this.count(), 0);
        return root === null ? null : new Id<InstanceKey>(root);
    }

    evaluationRoot(position: uint32): EvaluationRoot {
        return new EvaluationRoot(this.requireRoot(position), position >= this.count());
    }

    requireRoot(position: uint32): InstanceId {
        const root = this.root(position);
        if (root === null) {
            throw new Error("Missing body of a request");
        }
        return root;
    }

    // All roots come before the first callee.
    private reserve(this: mut<PrivateGroup>, headers: Headers, group: mut<Demand>): void {
        const constants: borrow<IdList<Declaration>> = this.reached.constants;
        for (let i: uint32 = 0; i < constants.count(); i += 1) {
            const id = constants.at(i);
            const position = headers.module(id);
            if (position === null) {
                throw new Error("Constant without a number");
            }
            const root = group.fragment(id, this.inputs.source(id).result());
            this.roots.insert(position, 0, root.position);
        }
        const asked: borrow<Asked | null> = this.asked;
        if (asked === null) {
            return;
        }
        const root = group.fragment(asked.owner, asked.source.result());
        const position = this.count();
        this.roots.insert(position, 0, root.position);
    }

    // The requests that no application of a generic function has.
    private numbers(headers: Headers, bodies: Bodies, group: mut<Demand>): Requests {
        let result = new Requests(this.count());
        const constants: borrow<IdList<Declaration>> = this.reached.constants;
        for (let i: uint32 = 0; i < constants.count(); i += 1) {
            result.collect(headers, group, constants.at(i), this.inputs.source(constants.at(i)).rows(), false);
        }
        const asked: borrow<Asked | null> = this.asked;
        if (asked !== null) {
            result.collect(headers, group, asked.owner, asked.source.rows(), false);
        }
        const helpers: borrow<IdList<Declaration>> = this.reached.helpers;
        for (let i: uint32 = 0; i < helpers.count(); i += 1) {
            const id = helpers.at(i);
            // A slash call is closed even inside a generic proof. Other operands wait for an application.
            const proof = generic(this.bindings, headers, id);
            if (!proof || this.bindings.hasSlash(id)) {
                result.collect(headers, group, id, bodies.source(id).rows(), proof);
            }
        }
        const waiting: borrow<List<Waiting>> = this.reached.waiting;
        for (let i: uint32 = 0; i < rowCount(waiting); i += 1) {
            const row = rowAt(waiting, i);
            if (row.application !== null) {
                continue;
            }
            const rows: borrow<TypedRows> = bodies.source(row.owner).rows();
            result.computed(headers, group, row.owner, rows, placeOf(rows, row.place));
        }
        return move(result);
    }

    private search(
        headers: mut<Headers>,
        bodies: mut<Bodies>,
        group: mut<Demand>,
        search: mut<Activations>,
        reports: mut<Reports>,
    ): boolean {
        const constants: borrow<IdList<Declaration>> = this.reached.constants;
        for (let i: uint32 = 0; i < constants.count(); i += 1) {
            if (!bodies.searchFragment(search, headers, this.inputs.source(constants.at(i)), reports)) {
                return false;
            }
        }
        const asked: borrow<Asked | null> = this.asked;
        if (asked !== null && !bodies.searchFragment(search, headers, asked.source, reports)) {
            return false;
        }
        const helpers: borrow<IdList<Declaration>> = this.reached.helpers;
        for (let i: uint32 = 0; i < helpers.count(); i += 1) {
            const id = helpers.at(i);
            if (generic(this.bindings, headers, id)) {
                continue;
            }
            if (!bodies.searchDefinition(search, headers, id, reports)) {
                return false;
            }
        }
        if (!bodies.texts(headers, group, search, this.reached.waiting, reports)) {
            return false;
        }
        return this.reached.extent.same(groupCallsAndClaims)
            ? bodies.expandAll(headers, group, search, reports)
            : bodies.expand(headers, group, search, reports);
    }

    // The group and the program have the findings of the search again.
    private collect(
        this: mut<PrivateGroup>,
        headers: mut<Headers>,
        bodies: mut<Bodies>,
        group: mut<Demand>,
        reports: mut<Reports>,
    ): boolean {
        this.operands = this.numbers(headers, bodies, group);
        this.applied = new AppliedRequests(this.operands.end());
        if (this.reached.applied) {
            reports.beginSearch(0);
            const quiet = reports.beginTrial();
            let search = new Activations(this.bindings, this.operands, this.count());
            const complete = this.search(headers, bodies, group, search, reports);
            reports.discardTrial(quiet);
            reports.endSearch();
            if (!complete) {
                return false;
            }
            this.applied = move(search).finish();
        }
        const waiting: borrow<List<Waiting>> = this.reached.waiting;
        for (let i: uint32 = 0; i < rowCount(waiting); i += 1) {
            const row = rowAt(waiting, i);
            this.texts.mark(group, row.place, row.key(), row.text);
        }
        return true;
    }

    // All request ids precede the first callee.
    verify(
        this: mut<PrivateGroup>,
        headers: mut<Headers>,
        bodies: mut<Bodies>,
        group: mut<Demand>,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        bodies.begin();
        const before = reports.findingCount();
        // An instance would find a type that is wrong once more.
        if (!headers.finishRequirements(reports) || reports.findingCount() !== before) {
            return false;
        }
        this.reserve(headers, group);
        if (!this.collect(headers, bodies, group, reports)) {
            return false;
        }
        if (group.count() === 0) {
            return true;
        }
        const constants: borrow<IdList<Declaration>> = this.reached.constants;
        for (let i: uint32 = 0; i < constants.count(); i += 1) {
            if (!bodies.fragment(headers, group, this.inputs.source(constants.at(i)), rows, reports)) {
                return false;
            }
        }
        const asked: borrow<Asked | null> = this.asked;
        if (asked !== null && !bodies.fragment(headers, group, asked.source, rows, reports)) {
            return false;
        }
        if (!this.lower(headers, bodies, group, rows, reports)) {
            return false;
        }
        // An evaluation cannot use what a finding left out.
        return bodies.verifyRequests(headers, group, rows, reports) && reports.findingCount() === before;
    }

    private lower(
        this: mut<PrivateGroup>,
        headers: mut<Headers>,
        bodies: mut<Bodies>,
        group: mut<Demand>,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        const asked: borrow<Asked | null> = this.asked;
        const empty: Source | null = null;
        for (let i = this.count(); i < this.operands.end(); i += 1) {
            const input = this.operands.at(i).origin;
            const first = group.arrows.count();
            // An owner that is neither a constant nor the question is a function whose source is checked.
            const owner = input.owner;
            const fragment: borrow<Source | null> = this.inputs.has(owner)
                ? this.inputs.source(owner)
                : asked !== null && asked.owner.same(owner)
                  ? asked.source
                  : empty;
            const operand = new OperandSource(input, fragment);
            const body = bodies.lowerOperand(headers, group, operand, rows, reports);
            if (body === null) {
                return false;
            }
            bodies.operand(first, move(body));
        }
        for (let i = this.operands.end(); i < this.end(); i += 1) {
            if (!bodies.appliedOperand(headers, group, this.applied.at(i), rows, reports)) {
                return false;
            }
        }
        return true;
    }
}
