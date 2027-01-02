import type { BodyStamps } from "../../core/bodies/structure.js";
import type { DriverSource } from "../../source/project.js";
import { wrapper } from "../applications/entries.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Requests } from "./requests.js";
import { RefusedSource, Sources } from "./sources.js";
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { IdList } from "../../base/identity/list.js";
import type { Constant } from "../../core/storage/constant.js";
import { type BodyId, DeliveryKey, ExternalKey, type InstanceId, InstanceKey } from "../../core/storage/key.js";
import { Run, type DirectRows } from "../../core/storage/run.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type Conversion, Range, Template, templatePart, varies } from "../../instances/template.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Effects } from "../../verify/effects/effects.js";
import { Demands } from "../../verify/places/demands.js";
import { Callers } from "../../verify/effects/callers.js";
import { Runner, Threads, type ThreadTie } from "../../verify/obligations/threads.js";
import { Demand, demandProof } from "../applications/demand.js";
import { contained, Groups } from "./groups.js";
import { ApplicationOutput, Expansion, Shared } from "../applications/instantiate.js";
import { direct, Facts, Pending, type Projected } from "../applications/pending.js";
import { BodyOutput, generic } from "../applications/translation.js";

class ProofWork {
    operands: Requests;
    pending: Pending;
    roots: IdList<InstanceKey>;
    ranges: Arena<Range>;

    stamps: mut<BodyStamps, stamps>;

    constructor(stamps: mut<BodyStamps>) {
        this.stamps = stamps;
        this.operands = new Requests(0);
        this.pending = new Pending();
        this.roots = new IdList<InstanceKey>();
        this.ranges = new Arena<Range>();
    }
}

export class Reach {
    readonly reason: ThreadTie | null;
    readonly calls: IdList<InstanceKey>;

    constructor(reason: ThreadTie | null, calls: owned<IdList<InstanceKey>>) {
        this.reason = reason;
        this.calls = move(calls);
    }
}

// Whether this is the body of a cleanup method, and no value that it requires.
function hooked(group: Demand, root: InstanceId): boolean {
    return group.answers.operand(root) === null && group.layouts.hooked(group.at(root.position));
}

// Each proof has its own symbolic application ids. A recursive call points to the representative for effects.
export class Proof {
    private definitions: PairIndex;
    private fragments: PairIndex;
    bodies: Arena<Template>;
    shared: Shared;
    private roots: IdList<InstanceKey>;
    // What the bodies call and what ties them, before anything is spread.
    threads: Threads;
    private outgoing: Callers<Runner>;
    private solved: Effects | null;

    constructor() {
        this.solved = null;
        this.definitions = new PairIndex();
        this.fragments = new PairIndex();
        this.bodies = new Arena<Template>();
        this.shared = new Shared();
        this.roots = new IdList<InstanceKey>();
        this.threads = new Threads();
        this.outgoing = new Callers<Runner>(0, new IdList<Runner>());
    }

    effects(): borrow<Effects, this> {
        const effects: borrow<Effects | null> = this.solved;
        if (effects === null) {
            throw new Error("Missing settled symbolic effects");
        }
        return effects;
    }

    root(id: DeclarationId): InstanceId {
        const position = this.definitions.lookup(id.position, 0);
        if (position === null) {
            throw new Error("Missing proof for a generic declaration");
        }
        return this.roots.at(position);
    }

    // What ties this body, and the declared functions that it calls. The body of an arrow belongs to its function.
    reach(start: BodyId): Reach {
        let reason: ThreadTie | null = null;
        let calls = new IdList<InstanceKey>();
        let seen = new PairIndex();
        let pending = createList<BodyId>();
        appendRow<BodyId>(pending, start);
        for (let next: uint32 = 0; next < rowCount(pending); next += 1) {
            const body = rowAt(pending, next);
            if (reason === null) {
                reason = this.threads.reason(body);
            }
            const callees = this.threads.called(body, this.outgoing);
            for (let i: uint32 = 0; i < rowCount(callees); i += 1) {
                const callee = rowAt(callees, i);
                if (is<Id<InstanceKey>>(callee)) {
                    calls.append(callee);
                } else if (seen.insert(callee.position, 0, 0) === null) {
                    appendRow<BodyId>(pending, callee);
                }
            }
        }
        return new Reach(reason, move(calls));
    }

    operand(node: NodeId): borrow<Template, this> {
        const position = this.fragments.lookup(node.position, 0);
        if (position === null) {
            throw new Error("Missing proof for a required value");
        }
        return this.bodies.at(new Id<Template>(position));
    }

    template(id: DeclarationId): borrow<Template, this> {
        const position = this.definitions.lookup(id.position, 0);
        if (position === null) {
            throw new Error("Missing proof for a generic declaration");
        }
        return this.bodies.at(new Id<Template>(position));
    }

    private collect(
        this: mut<Proof>,
        headers: mut<Headers>,
        group: mut<Demand>,
        work: mut<ProofWork>,
        sources: mut<Sources>,
        reports: mut<Reports>,
    ): boolean {
        while (true) {
            if (work.pending.count() === group.count()) {
                break;
            }
            const i = work.pending.count();
            const id = group.at(i);
            this.shared.applications.append(group.key(i));
            const open = generic(group.bindings, headers, id);
            const input = group.answers.operand(new Id<InstanceKey>(i));
            if (input !== null) {
                const operand = work.operands.at(input);
                this.fragments.insert(operand.site.position, 0, work.roots.count());
                work.roots.append(operand.root);
            } else if (open) {
                const root = group.reserveDefinition(headers, id, reports);
                if (root === null) {
                    return false;
                }
                if (root.position !== i) {
                    work.pending.alias(root.position);
                    continue;
                }
                this.definitions.insert(id.position, 0, work.roots.count());
                work.roots.append(root);
            }
            const first = this.shared.constants.count();
            const closures = group.arrows.count();
            const conversions = rowCount(group.conversions);
            let output = new BodyOutput(this.shared.constants, work.stamps);
            const translated =
                input === null
                    ? sources.translate(headers, group, id, output, reports)
                    : work.operands.at(input).origin.lower(headers, group, sources.at(id).rows(), output, reports);
            if (reports.stopped()) {
                return false;
            }
            const bodies = is<RefusedSource>(translated) ? null : move(translated);
            if (bodies !== null && open && input === null) {
                work.operands.collect(headers, group, id, sources.at(id).rows(), false);
                work.operands.made(headers, group, id, sources.at(id).rows());
            }
            const varied = open && bodies !== null && varies(headers.types(), bodies, this.shared.constants, first);
            work.pending.add(closures, direct(move(bodies)));
            if (varied) {
                work.pending.varied.replace(i, 1);
            }
            if (open) {
                const constants = new Run<Constant, DirectRows>(first, this.shared.constants.count() - first);
                const values = new Run<Conversion, DirectRows>(conversions, rowCount(group.conversions) - conversions);
                work.ranges.add(new Range(closures, constants, values));
            }
        }
        if (!headers.finishRequirements(reports)) {
            return false;
        }
        work.pending.published = group.count();
        this.shared.arrows.append(group.arrows);
        for (let i: uint32 = 0; i < group.externals.count(); i += 1) {
            const id = new Id<ExternalKey>(i);
            this.shared.externals.intern(group.externals.at(id), group.externals.header(id), group.externals.rules(id));
        }
        for (let i: uint32 = 0; i < group.deliveries.count(); i += 1) {
            const id = new Id<DeliveryKey>(i);
            this.shared.deliveries.intern(group.deliveries.at(id), group.deliveries.claim(id));
        }
        for (let i: uint32 = 0; i < work.roots.count(); i += 1) {
            this.roots.append(work.roots.at(i));
        }
        for (let i: uint32 = 0; i < rowCount(group.conversions); i += 1) {
            appendRow(this.shared.conversions, rowAt(group.conversions, i));
        }
        return group.contracts(headers, reports);
    }

    // A cleanup method lets an error out, whatever the types are. If only some types do that, the instance has the finding.
    private cleanups(facts: Facts, group: Demand, work: ProofWork, effects: Effects, reports: mut<Reports>): boolean {
        const constants: borrow<Arena<Constant>> = this.shared.constants;
        let found = false;
        for (let i: uint32 = 0; i < this.roots.count(); i += 1) {
            if (hooked(group, this.roots.at(i)) && effects.written(this.roots.at(i))) {
                found = true;
            }
        }
        if (!found) {
            return true;
        }
        const always = work.pending.effects(facts, constants, constants, true, reports);
        if (always === null) {
            return false;
        }
        for (let i: uint32 = 0; i < this.roots.count(); i += 1) {
            if (hooked(group, this.roots.at(i)) && !contained(group, this.roots.at(i), always, reports)) {
                return false;
            }
        }
        return true;
    }

    prove(
        this: mut<Proof>,
        headers: mut<Headers>,
        group: mut<Demand>,
        work: mut<ProofWork>,
        sources: mut<Sources>,
        reports: mut<Reports>,
    ): boolean {
        const before = reports.findingCount();
        if (!this.collect(headers, group, work, sources, reports) || reports.findingCount() !== before) {
            return false;
        }
        const constants: borrow<Arena<Constant>> = this.shared.constants;
        const facts = new Facts(headers, group);
        const effects = work.pending.effects(facts, constants, constants, false, reports);
        if (effects === null) {
            return false;
        }
        if (sources.settled && !this.cleanups(facts, group, work, effects, reports)) {
            return false;
        }
        const groups = new Groups(facts, effects);
        let demands = new Demands();
        let threads = new Threads();
        for (let i: uint32 = 0; i < work.roots.count(); i += 1) {
            const open = work.pending.take(work.roots.at(i).position);
            if (open === null) {
                continue;
            }
            const code = groups.check(move(open), constants, demands, threads, reports);
            if (reports.stopped()) {
                return false;
            }
            if (code === null || reports.findingCount() !== before) {
                continue;
            }
            const range = work.ranges.at(new Id<Range>(i));
            const part = templatePart(move(code), constants, range, reports, work.stamps);
            if (part === null) {
                return false;
            }
            const position = this.bodies.add(new Template(headers.types(), move(part), constants, range));
            if (!position.same(new Id<Template>(i))) {
                throw new Error("Missing verified template");
            }
        }
        groups.convert(constants, demands);
        demands.solve(reports);
        this.outgoing = threads.outgoing();
        this.threads = move(threads);
        if (sources.settled) {
            this.solved = move(effects);
        }
        return !reports.stopped() && reports.findingCount() === before;
    }
}

export class Templates {
    private readonly driver: DriverSource | null;
    private groups: Arena<Proof>;
    private owners: PairIndex;
    sources: Sources;

    constructor(driver: DriverSource | null) {
        this.driver = driver;
        this.groups = new Arena<Proof>();
        this.owners = new PairIndex();
        this.sources = new Sources();
    }

    has(id: DeclarationId): boolean {
        return this.owners.lookup(id.position, 0) !== null;
    }

    // A proof also has the effects of what it calls, so none of them stays.
    forget(this: mut<Templates>): void {
        this.sources.forget();
        this.groups = new Arena<Proof>();
        this.owners = new PairIndex();
    }

    retain(this: mut<Templates>, saving: boolean): void {
        this.sources.saving = saving;
    }

    private verify(
        this: mut<Templates>,
        headers: mut<Headers>,
        group: mut<Demand>,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): boolean {
        if (group.count() === 0) {
            return true;
        }
        // Instance numbers belong to one demand. Specialization relocates
        // this ordinary call along with the other calls in the template.
        const driver = this.driver;
        if (driver !== null) {
            const plain = wrapper(driver.key, "plain", headers, group, reports);
            if (plain === null) {
                return false;
            }
            group.plainJob = plain;
        }
        let proof = new Proof();
        let representatives = new ProofWork(stamps);
        const saving = this.sources.saving;
        this.sources.saving = true;
        const sound = proof.prove(headers, group, representatives, this.sources, reports);
        this.sources.saving = saving;
        if (!sound) {
            return false;
        }
        const position = this.groups.add(move(proof)).position;
        for (let i: uint32 = 0; i < representatives.roots.count(); i += 1) {
            const root = representatives.roots.at(i);
            if (group.answers.operand(root) === null) {
                this.owners.insert(group.at(root.position).position, 0, position);
            }
        }
        return true;
    }

    prove(
        this: mut<Templates>,
        bindings: Bindings,
        headers: mut<Headers>,
        group: mut<Demand>,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): boolean {
        if (!this.sources.settled || this.groups.count() !== 0 || !group.symbolic || group.count() !== 0) {
            throw new Error("The final proof requires a fresh symbolic table");
        }
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (!headers.hasBody(bindings, id) || !generic(bindings, headers, id)) {
                continue;
            }
            if (group.reserveDefinition(headers, id, reports) === null) {
                return false;
            }
        }
        if (!this.verify(headers, group, reports, stamps)) {
            return false;
        }
        const expected: uint32 = group.count() === 0 ? 0 : 1;
        if (this.groups.count() !== expected) {
            throw new Error("Inconsistent final proof count");
        }
        return headers.implementationDomains(bindings.syntax(), reports) && !reports.hasErrors();
    }

    hasFinalProof(headers: Headers, group: Demand): boolean {
        const expected: uint32 = group.count() === 0 ? 0 : 1;
        if (!group.symbolic || !this.sources.settled || this.groups.count() < expected) {
            throw new Error("Inconsistent final symbolic table");
        }
        const bindings: borrow<Bindings> = group.bindings;
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (headers.hasBody(bindings, id) && generic(bindings, headers, id)) {
                const groupId = this.owners.lookup(id.position, 0);
                if (expected === 0 || groupId === null || groupId !== 0) {
                    throw new Error("Definition belongs to a different proof");
                }
                const position = this.proof(0).root(id).position;
                if (position >= group.count() || group.key(position).made() || !group.at(position).same(id)) {
                    throw new Error("Missing definition in final symbolic table");
                }
            }
        }
        return expected !== 0;
    }

    proof(position: uint32): borrow<Proof, this> {
        return this.groups.at(new Id<Proof>(position));
    }

    at(id: DeclarationId): borrow<Proof, this> {
        const position = this.owners.lookup(id.position, 0);
        if (position === null) {
            throw new Error("Missing template group");
        }
        return this.proof(position);
    }

    // Proves the definition if nobody has asked for it yet.
    require(
        this: mut<Templates>,
        bindings: Bindings,
        headers: mut<Headers>,
        id: DeclarationId,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): boolean {
        if (this.has(id)) {
            return true;
        }
        let group = new Demand(bindings, demandProof);
        return group.reserveDefinition(headers, id, reports) !== null && this.verify(headers, group, reports, stamps);
    }

    // Checks an application of the evaluation again, with the values that are there now.
    review(
        headers: mut<Headers>,
        demand: mut<Demand>,
        index: uint32,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): void {
        const key = demand.key(index);
        const proof = this.at(key.declaration());
        let expansion = new Expansion(proof.template(key.declaration()), proof.shared, demand.requested(index), stamps);
        let output = new Arena<Constant>();
        let literals = new PairIndex();
        let destination = new ApplicationOutput(index, output, literals);
        expansion.build(headers, demand, destination, reports);
    }

    body(
        this: mut<Templates>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        output: mut<ApplicationOutput>,
        stamps: mut<BodyStamps>,
        reports: mut<Reports>,
    ): Projected | RefusedSource | null {
        const index = output.index;
        const key = demand.key(index);
        const id = key.declaration();
        if (!generic(demand.bindings, headers, id)) {
            let ordinary = new BodyOutput(output.constants, stamps);
            const translated = this.sources.translate(headers, demand, id, ordinary, reports);
            return is<RefusedSource>(translated) ? translated : direct(move(translated));
        }
        if (!this.require(demand.bindings, headers, id, reports, stamps)) {
            return null;
        }
        const proof = this.at(id);
        let expansion = new Expansion(proof.template(id), proof.shared, demand.requested(index), stamps);
        return expansion.build(headers, demand, output, reports);
    }
}
