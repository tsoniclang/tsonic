import { GroupTokens } from "./group-tokens.js";
import { boundFresh, boundReceiver } from "../../source/facts.js";
// Part 9 §6. Prove the actual operation at each transfer before thread obligations are solved.
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Graph } from "../../base/order/graph.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { ClosureBuild } from "../../core/operations/build.js";
import { bodyOfTarget, Call, externalOfTarget } from "../../core/operations/call.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { CallableConstant, type Constant } from "../../core/storage/constant.js";
import type { DeliveryKey, ExternalKey, InstanceKey } from "../../core/storage/key.js";
import type { Taken } from "../../core/storage/place.js";
import { CaptureSlot, InputSlot, type Slot, type SlotId } from "../../core/storage/slot.js";
import { issueSEND01 } from "../../diagnostics/codes.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { sendable, shareable, type ThreadCapability } from "../../names/declarations/standard.js";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { ThreadClaim } from "../../signatures/types/threads.js";
import type { Span } from "../../source/span.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { kindCallable, kindVoid } from "../../types/domains/domains.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Demand } from "../applications/demand.js";
import type { Pending } from "../applications/pending.js";
import type { Entry } from "../rows/boundary.js";
import { functionSources } from "./function-sources.js";
import { argument, buildAt, type FunctionSource } from "../rows/function-source.js";
import type { ProgramRows } from "../rows/program.js";
import type { Bonds } from "../templates/bonds.js";

// An instance and the position of the body inside it. The function itself is at zero.
class Owner implements ImplicitlyCopyable {
    readonly group: uint32;
    readonly position: uint32;

    constructor(group: uint32, position: uint32) {
        this.group = group;
        this.position = position;
    }
}

class Site implements ImplicitlyCopyable {
    readonly owner: Owner;
    readonly operation: OperationId;

    constructor(owner: Owner, operation: OperationId) {
        this.owner = owner;
        this.operation = operation;
    }
}

class Supply implements ImplicitlyCopyable {
    readonly owner: Owner;
    readonly value: Taken;
    readonly transfer: Span;

    readonly capability: ThreadCapability;
    readonly scoped: boolean;

    // Scoped and unscoped calls impose different lifetime requirements.
    key(): uint32 {
        if (this.scoped) {
            return this.capability.send ? 3 : 2;
        }
        return this.capability.send ? 1 : 0;
    }

    constructor(owner: Owner, value: Taken, transfer: Span, capability: ThreadCapability, scoped: boolean) {
        this.scoped = scoped;
        this.capability = capability;
        this.owner = owner;
        this.value = value;
        this.transfer = transfer;
    }
}

function code(pending: Pending, owner: Owner): borrow<BodyRows, pending> {
    const group = rowAt(pending.groups, owner.group);
    if (group === null) {
        throw new Error("Missing a published caller");
    }
    return rowAt(group.bodies, owner.position).rows;
}

// An exported routine or one called through a value or an interface can have callers outside the direct edges.
class Callers {
    unknown: PairIndex;
    incoming: Graph;
    sites: List<Site>;
    builds: PairIndex;

    constructor(rows: ProgramRows, count: uint32) {
        this.incoming = new Graph(count);
        this.sites = createList<Site>();
        this.builds = new PairIndex();
        this.unknown = new PairIndex();
        for (let i: uint32 = 0; i < rows.entries.count(); i += 1) {
            this.unknown.insert(rows.entries.at(new Id<Entry>(i)).instance.position, 0, 0);
        }
        for (let i: uint32 = 0; i < rows.deliveries.count(); i += 1) {
            const methods = rows.deliveries.at(new Id<DeliveryKey>(i)).functions;
            for (let j: uint32 = 0; j < methods.count; j += 1) {
                this.unknown.insert(rows.pool.at(methods, j).position, 0, 0);
            }
        }
        for (let i: uint32 = 0; i < rows.constants.count(); i += 1) {
            const value = rows.constants.at(new Id<Constant>(i));
            if (!is<CallableConstant>(value)) {
                continue;
            }
            const target = value.target;
            if (is<Id<InstanceKey>>(target)) {
                this.unknown.insert(target.position, 0, 0);
            }
        }
    }

    add(this: mut<Callers>, site: Site, target: uint32): void {
        this.incoming.connect(target, rowCount(this.sites));
        appendRow(this.sites, site);
    }

    build(this: mut<Callers>, site: Site, action: ClosureBuild): void {
        this.builds.insert(action.body.position, 0, rowCount(this.sites));
        appendRow(this.sites, site);
    }
}

// One work list for the closed program. Each forwarded input needs every incoming value, even in a recursive group.
export class Workers {
    private headers: mut<Headers, headers>;
    private bonds: mut<Bonds, bonds>;
    private reports: mut<Reports, reports>;
    private supplies: List<Supply>;
    private inputs: PairIndex;
    private arrows: PairIndex;
    private functions: PairIndex;

    constructor(headers: mut<Headers>, bonds: mut<Bonds>, reports: mut<Reports>) {
        this.headers = headers;
        this.bonds = bonds;
        this.reports = reports;
        this.supplies = createList<Supply>();
        this.inputs = new PairIndex();
        this.arrows = new PairIndex();
        this.functions = new PairIndex();
    }

    private refuse(this: mut<Workers>, transfer: Span, related: Span | null): boolean {
        this.reports.report(Finding.plain(issueSEND01, transfer, related));
        return false;
    }

    // Admission has checked the modes and the type bounds. Ask for the methods and releases of the closed types.
    private signature(this: mut<Workers>, type: TypeId, site: Span): void {
        const count = this.headers.types().parameterCount(type);
        for (let i: uint32 = 0; i < count; i += 1) {
            const input = this.headers.types().parameterType(type, i);
            appendRow(this.headers.claims, new ThreadClaim(site, input, sendable));
        }
        const result = this.headers.types().resultType(type);
        if (!this.headers.types().kind(result).same(kindVoid)) {
            appendRow(this.headers.claims, new ThreadClaim(site, result, sendable));
        }
    }

    private index(
        this: mut<Workers>,
        pending: Pending,
        rows: mut<ProgramRows>,
        syntax: Syntax,
        callers: mut<Callers>,
    ): boolean {
        const tokens = new GroupTokens(rows, this.headers);
        for (let i: uint32 = 0; i < pending.published; i += 1) {
            const group = rowAt(pending.groups, i);
            if (group === null) {
                continue;
            }
            for (let j: uint32 = 0; j < rowCount(group.bodies); j += 1) {
                const owner = new Owner(i, j);
                const body: borrow<BodyRows> = rowAt(group.bodies, j).rows;
                if (tokens.present && !tokens.check(body, owner.position === 0 ? i : null, syntax, this.reports)) {
                    return false;
                }
                if (body.operations.count() === 0) {
                    continue;
                }
                const first = body.operations.at(new Id<OperationRow>(0)).origin;
                if (!this.reports.admitWork(chargePublication, body.operations.count(), syntax.span(first.node))) {
                    return false;
                }
                for (let k: uint32 = 0; k < body.operations.count(); k += 1) {
                    const id = new Id<OperationRow>(k);
                    const row = body.operations.at(id);
                    const op = row.operation;
                    if (is<ClosureBuild>(op)) {
                        callers.build(new Site(owner, id), op);
                        const type = body.slots.at(op.result).type;
                        const contract = this.headers.types().at(type).contract;
                        if (contract !== null) {
                            const site = syntax.span(row.origin.node);
                            if (
                                contract.sends &&
                                !this.closure(
                                    rows,
                                    syntax,
                                    new Supply(owner, op.result, site, sendable, false),
                                    body,
                                    op,
                                )
                            ) {
                                return false;
                            }
                            if (
                                contract.shares &&
                                !this.closure(
                                    rows,
                                    syntax,
                                    new Supply(owner, op.result, site, shareable, false),
                                    body,
                                    op,
                                )
                            ) {
                                return false;
                            }
                        }
                    }
                    if (!is<Call>(op)) {
                        continue;
                    }
                    const target = bodyOfTarget(op.target);
                    if (is<Id<InstanceKey>>(target)) {
                        callers.add(new Site(owner, id), target.position);
                    }
                    const native = externalOfTarget(op.target);
                    if (native === null) {
                        continue;
                    }
                    const external = rows.externals.at(native);
                    for (let n: uint32 = 0; n < op.inputs.count; n += 1) {
                        if (!external.rules.input(n).calls.foreign) {
                            continue;
                        }
                        const site = syntax.span(row.origin.node);
                        const type = rows.inputs.at(rows.pool.at(external.signature.inputs, n)).type;
                        this.signature(type, site);
                        const bound = external.rules.input(n).bound;
                        const scoped = bound !== null && bound.same(boundReceiver);
                        appendRow(this.supplies, new Supply(owner, argument(body, op, n), site, sendable, scoped));
                    }
                }
            }
        }
        return true;
    }

    private forward(this: mut<Workers>, pending: Pending, callers: Callers, supply: Supply, position: uint32): boolean {
        const owner = supply.owner;
        const group = owner.group;
        if (owner.position !== 0 || callers.unknown.lookup(group, 0) !== null || callers.incoming.first(group) === 0) {
            return this.refuse(supply.transfer, null);
        }
        if (this.inputs.insert(group, position * 4 + supply.key(), 0) !== null) {
            return true;
        }
        for (let edge = callers.incoming.first(group); edge !== 0; edge = callers.incoming.next(edge)) {
            const site: Site = rowAt(callers.sites, callers.incoming.target(edge));
            const body = code(pending, site.owner);
            const op = body.operations.at(site.operation).operation;
            if (!is<Call>(op)) {
                throw new Error("Expected the supplying call");
            }
            appendRow(
                this.supplies,
                new Supply(site.owner, argument(body, op, position), supply.transfer, supply.capability, supply.scoped),
            );
        }
        return true;
    }

    private captured(
        this: mut<Workers>,
        pending: Pending,
        callers: Callers,
        supply: Supply,
        position: uint32,
    ): boolean {
        if (supply.owner.position === 0) {
            return this.refuse(supply.transfer, null);
        }
        const arrow = pending.firsts.at(supply.owner.group) + supply.owner.position - 1;
        const index = callers.builds.lookup(arrow, 0);
        if (index === null) {
            return this.refuse(supply.transfer, null);
        }
        const site: Site = rowAt(callers.sites, index);
        const body = code(pending, site.owner);
        const build = buildAt(body, site.operation);
        const capture = body.captures.at(body.pool.at(build.captures, position));
        if (!supply.scoped && !body.slots.at(capture.value).content.owned()) {
            return this.refuse(supply.transfer, null);
        }
        appendRow(
            this.supplies,
            new Supply(site.owner, capture.value, supply.transfer, supply.capability, supply.scoped),
        );
        return true;
    }

    private closure(
        this: mut<Workers>,
        rows: mut<ProgramRows>,
        syntax: Syntax,
        supply: Supply,
        body: BodyRows,
        build: ClosureBuild,
    ): boolean {
        if (this.arrows.insert(build.body.position, supply.key(), 0) !== null) {
            return true;
        }
        if (!supply.capability.send && build.exclusive) {
            return this.refuse(supply.transfer, null);
        }
        this.bonds.worker(supply.transfer, build.body);
        for (let i: uint32 = 0; i < build.captures.count; i += 1) {
            const capture = body.captures.at(body.pool.at(build.captures, i));
            const site = syntax.span(capture.use.node);
            const slot = body.slots.at(capture.value);
            if (!supply.scoped && !slot.content.owned()) {
                return this.refuse(supply.transfer, site);
            }
            const need = slot.content.read() ? shareable : supply.capability;
            if (this.headers.types().kind(slot.type).same(kindCallable)) {
                appendRow(this.supplies, new Supply(supply.owner, capture.value, supply.transfer, need, supply.scoped));
                continue;
            }
            const claim = new ThreadClaim(site, slot.type, need);
            if (!this.headers.requireThread(syntax, claim, this.reports)) {
                return this.refuse(supply.transfer, site);
            }
            rows.requestBound(slot.type, claim.capability);
        }
        return true;
    }

    private check(
        this: mut<Workers>,
        pending: Pending,
        rows: mut<ProgramRows>,
        syntax: Syntax,
        callers: Callers,
        supply: Supply,
    ): boolean {
        const body = code(pending, supply.owner);
        if (
            !this.reports.admitWork(
                chargePublication,
                1 + body.operations.count() + body.slots.count(),
                supply.transfer,
            )
        ) {
            return false;
        }
        const types = this.headers.types();
        const capability = supply.capability;
        const qualified = (slot: SlotId): boolean => types.threadQualified(body.slots.at(slot).type, capability);
        const value = supply.value;
        if (is<Id<Slot>>(value) && qualified(value)) {
            return true;
        }
        const sources = functionSources(rows, body, value, qualified);
        if (sources === null) {
            return this.refuse(supply.transfer, null);
        }
        if (is<Id<OperationRow>>(sources)) {
            return this.refuse(supply.transfer, syntax.span(body.operations.at(sources).origin.node));
        }
        for (let i: uint32 = 0; i < rowCount(sources); i += 1) {
            const source: FunctionSource = rowAt(sources, i);
            if (is<Id<InstanceKey>>(source)) {
                if (this.functions.insert(source.position, 0, 0) === null) {
                    this.bonds.worker(supply.transfer, source);
                }
            } else if (is<Id<OperationRow>>(source)) {
                if (!this.closure(rows, syntax, supply, body, buildAt(body, source))) {
                    return false;
                }
            } else if (!this.headers.types().threadQualified(body.slots.at(source).type, capability)) {
                const role = body.slots.at(source).role;
                if (is<InputSlot>(role)) {
                    if (!this.forward(pending, callers, supply, role.position)) {
                        return false;
                    }
                } else if (is<CaptureSlot>(role)) {
                    if (!this.captured(pending, callers, supply, role.position)) {
                        return false;
                    }
                } else {
                    return this.refuse(supply.transfer, null);
                }
            }
        }
        return true;
    }

    private needed(rows: ProgramRows): boolean {
        if (this.headers.types().hasContracts()) {
            return true;
        }
        for (let i: uint32 = 0; i < rows.externals.count(); i += 1) {
            const external = rows.externals.at(new Id<ExternalKey>(i));
            for (let j: uint32 = 0; j < external.rules.parameterCount(); j += 1) {
                const rule = external.rules.parameter(j);
                if (rule.calls.foreign || (rule.bound !== null && rule.bound.same(boundFresh))) {
                    return true;
                }
            }
        }
        return false;
    }

    // Record the thread capability proved for each closed capture, including
    // environments reached through forwarded and nested callables.
    prove(this: mut<Workers>, pending: Pending, rows: mut<ProgramRows>, demand: Demand): boolean {
        const syntax = demand.bindings.syntax();
        if (!this.needed(rows)) {
            return true;
        }
        for (let i: uint32 = 0; i < rows.constants.count(); i += 1) {
            const value = rows.constants.at(new Id<Constant>(i));
            if (!is<CallableConstant>(value)) {
                continue;
            }
            const contract = this.headers.types().at(value.type).contract;
            if (contract === null || (!contract.sends && !contract.shares)) {
                continue;
            }
            const target = value.target;
            if (is<Id<InstanceKey>>(target)) {
                this.bonds.worker(
                    syntax.span(demand.bindings.nameNode(demand.key(target.position).declaration())),
                    target,
                );
            } else {
                const external = rows.externals.at(target);
                if (!external.rules.effects.independent) {
                    const site = syntax.span(external.origin.node);
                    this.reports.report(Finding.thread(site, null, external.name));
                    return false;
                }
            }
        }
        let callers = new Callers(rows, pending.published);
        if (!this.index(pending, rows, syntax, callers)) {
            return false;
        }
        for (let n: uint32 = 0; n < rowCount(this.supplies); n += 1) {
            const supply: Supply = rowAt(this.supplies, n);
            if (!this.check(pending, rows, syntax, callers, supply)) {
                return false;
            }
        }
        return true;
    }
}
