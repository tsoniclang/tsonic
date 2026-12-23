import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { IdList } from "../base/id-list.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import { InstanceKey } from "../core/key.js";
import { Run } from "../core/run.js";
import type { Reports } from "../diagnostics/reports.js";
import { type Conversion, Range, Template } from "../instances/template.js";
import type { DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, type List, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import { Demands } from "../verify/demands.js";
import { Threads } from "../verify/threads.js";
import { Demand } from "./demand.js";
import { Groups } from "./groups.js";
import { Expansion, Shared } from "./instantiate.js";
import { Facts, Pending } from "./pending.js";
import { check, generic, type Source } from "./translation.js";


// A helper can enter a template, one or more private requests, and the executable.
class Sources {
    private positions: PairIndex;
    private checked: Arena<Source>;
    saving: boolean;

    constructor() {
        this.positions = new PairIndex();
        this.checked = new Arena<Source>();
        this.saving = false;
    }

    translate(this: mut<Sources>, headers: mut<Headers>, demand: mut<Demand>, id: DeclarationId,
        output: mut<Arena<Constant>>, reports: mut<Reports>): List<Body> | null {
        const prior = this.positions.lookup(id.position, 0);
        if (prior !== null) return this.checked.at(new Id<Source>(prior)).translate(headers, demand, output, reports);
        const source = check(demand.bindings, headers, id, reports);
        if (source === null) return null;
        const result = source.translate(headers, demand, output, reports);
        if (this.saving) this.positions.insert(id.position, 0, this.checked.add(move(source)).position);
        return move(result);
    }
}

class ProofWork {
    pending: Pending;
    roots: IdList<InstanceKey>;
    ranges: Arena<Range>;

    constructor() {
        this.pending = new Pending();
        this.roots = new IdList<InstanceKey>();
        this.ranges = new Arena<Range>();
    }
}

// Each proof has its own symbolic application ids. A recursive call points to the representative for effects.
class Proof {
    private definitions: PairIndex;
    bodies: Arena<Template>;
    shared: Shared;

    constructor() {
        this.definitions = new PairIndex();
        this.bodies = new Arena<Template>();
        this.shared = new Shared();
    }

    template(id: DeclarationId): borrow<Template, this> {
        const position = this.definitions.lookup(id.position, 0);
        if (position === null) throw new Error("Missing proof for a generic declaration");
        return this.bodies.at(new Id<Template>(position));
    }

    private collect(this: mut<Proof>, headers: mut<Headers>, group: mut<Demand>,
        work: mut<ProofWork>, sources: mut<Sources>, reports: mut<Reports>): boolean {
        while (work.pending.count() < group.count()) {
            const i = work.pending.count();
            const id = group.at(i);
            this.shared.applications.append(group.key(i));
            const open = generic(group.bindings, headers, id);
            if (open) {
                const root = group.reserveDefinition(headers, id, reports);
                if (root === null) return false;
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
            const bodies = sources.translate(headers, group, id, this.shared.constants, reports);
            if (reports.stopped()) return false;
            work.pending.add(closures, move(bodies));
            if (open) {
                const constants = new Run<Constant>(first, this.shared.constants.count() - first);
                const values = new Run<Conversion>(conversions, rowCount(group.conversions) - conversions);
                work.ranges.add(new Range(closures, constants, values));
            }
        }
        if (!headers.finishRequirements(reports)) return false;
        work.pending.published = group.count();
        this.shared.arrows.append(group.arrows);
        for (let i: uint32 = 0; i < rowCount(group.conversions); i += 1) {
            appendRow(this.shared.conversions, rowAt(group.conversions, i));
        }
        return group.contracts(headers, reports);
    }

    prove(this: mut<Proof>, headers: mut<Headers>, group: mut<Demand>, work: mut<ProofWork>,
        sources: mut<Sources>, reports: mut<Reports>): boolean {
        if (!this.collect(headers, group, work, sources, reports)) return false;
        const constants: borrow<Arena<Constant>> = this.shared.constants;
        const facts = new Facts(headers, group);
        const effects = work.pending.effects(facts, constants, constants, reports);
        if (effects === null) return false;
        const groups = new Groups(facts, effects);
        let demands = new Demands();
        let threads = new Threads();
        for (let i: uint32 = 0; i < work.roots.count(); i += 1) {
            const open = work.pending.take(work.roots.at(i).position);
            if (open === null) continue;
            const code = groups.check(move(open), constants, demands, threads, reports);
            if (reports.stopped()) return false;
            if (code === null || reports.hasErrors()) continue;
            const range = work.ranges.at(new Id<Range>(i));
            const position = this.bodies.add(new Template(move(code), constants, range));
            if (!position.same(new Id<Template>(i))) throw new Error("Missing verified template");
        }
        groups.convert(constants, demands);
        demands.solve(reports);
        return !reports.stopped() && !reports.hasErrors();
    }
}

export class Templates {
    private groups: Arena<Proof>;
    private owners: PairIndex;
    private sources: Sources;

    constructor() {
        this.groups = new Arena<Proof>();
        this.owners = new PairIndex();
        this.sources = new Sources();
    }

    has(id: DeclarationId): boolean { return this.owners.lookup(id.position, 0) !== null; }
    retain(this: mut<Templates>, saving: boolean): void { this.sources.saving = saving; }

    private verify(this: mut<Templates>, headers: mut<Headers>, group: mut<Demand>, reports: mut<Reports>): boolean {
        if (group.count() === 0) return true;
        let proof = new Proof();
        let representatives = new ProofWork();
        const saving = this.sources.saving;
        this.sources.saving = true;
        if (!proof.prove(headers, group, representatives, this.sources, reports)) return false;
        this.sources.saving = saving;
        const position = this.groups.add(move(proof)).position;
        for (let i: uint32 = 0; i < representatives.roots.count(); i += 1) {
            const id = group.at(representatives.roots.at(i).position);
            this.owners.insert(id.position, 0, position);
        }
        return true;
    }

    prove(this: mut<Templates>, bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
        let group = new Demand(bindings, true);
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (headers.bodyResult(id) === null || this.has(id) || !generic(bindings, headers, id)) continue;
            if (group.reserveDefinition(headers, id, reports) === null) return false;
        }
        return this.verify(headers, group, reports);
    }

    body(this: mut<Templates>, headers: mut<Headers>, demand: mut<Demand>, index: uint32, output: mut<Arena<Constant>>,
        reports: mut<Reports>): List<Body> | null {
        const key = demand.key(index);
        const id = key.declaration;
        if (!generic(demand.bindings, headers, id)) return this.sources.translate(headers, demand, id, output, reports);
        if (!this.has(id)) {
            let group = new Demand(demand.bindings, true);
            if (group.reserveDefinition(headers, id, reports) === null || !this.verify(headers, group, reports)) return null;
        }
        const position = this.owners.lookup(id.position, 0);
        if (position === null) throw new Error("Missing template group");
        const proof: borrow<Proof> = this.groups.at(new Id<Proof>(position));
        const expansion = new Expansion(proof.template(id), proof.shared, demand.requested(index));
        return expansion.build(headers, key, demand, output, reports);
    }
}
