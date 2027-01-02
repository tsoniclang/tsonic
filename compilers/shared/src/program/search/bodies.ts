import type { BodyStamps } from "../../core/bodies/structure.js";
import { SearchInputs } from "./search.js";
import type { DriverSource } from "../../source/project.js";
import type { IdList } from "../../base/identity/list.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Activations } from "./activations.js";
import { Applied, type AppliedOperand, type Origin } from "../templates/requests.js";
import type { Body } from "../../core/bodies/body.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { BodyOutput, generated, generic, type Source, symbolic } from "../applications/translation.js";
import { type Roots, type Progress, type Waiting, waitingIn } from "./waiting.js";
import { Arena } from "../../base/identity/arena.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Id } from "../../base/identity/id.js";
import type { Constant } from "../../core/storage/constant.js";
import { ClosureKey, InstanceKey } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { GroupCode } from "../../instances/template.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Error, is, move, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { Keys } from "../../instances/keys.js";
import { Demands } from "../../verify/places/demands.js";
import { Threads } from "../../verify/obligations/threads.js";
import { copyDefinition, publish, publishClosure, publishCopy, settled } from "../types/declarations.js";
import { Forms } from "../templates/forms.js";
import { Bonds } from "../templates/bonds.js";
import { Demand } from "../applications/demand.js";
import { contained, Groups } from "../templates/groups.js";
import { ProgramRows } from "../rows/program.js";
import { direct, Facts, type Group, Pending } from "../applications/pending.js";
import { ApplicationOutput, Expansion } from "../applications/instantiate.js";
import { checkRefused } from "../templates/remaining.js";
import { Sources, ObservedBody, RefusedSource } from "../templates/sources.js";
import { Templates } from "../templates/templates.js";
import { Workers } from "./workers.js";

// The function, then its arrows in the order of their numbers.
function deliver(
    bindings: Bindings,
    facts: Facts,
    position: uint32,
    code: owned<GroupCode>,
    rows: mut<ProgramRows>,
): void {
    let rest = move(code);
    const body = rest.take();
    settled(body.body, facts.demand.early);
    const key = facts.demand.key(position);
    if (key.made()) {
        const origin = facts.demand.followed.clones.origin(position);
        const source = copyDefinition(bindings, facts.headers, key, origin);
        publishCopy(source, facts.headers, facts.demand.header(position), move(body), rows);
    } else {
        publish(bindings, facts.headers, facts.demand.selected(position), move(body), rows);
    }
    while (rest.count() !== 0) {
        const arrow = rest.take();
        settled(arrow.body, facts.demand.early);
        publishClosure(facts.headers, facts.demand.arrows, move(arrow), rows);
    }
}

export class OperandSource {
    readonly input: Origin;
    readonly fragment: borrow<Source | null, fragment>;

    constructor(input: Origin, fragment: Source | null) {
        this.input = input;
        this.fragment = fragment;
    }
}

export class Bodies {
    observe(this: mut<Bodies>): void {
        this.templates.sources.retired = new Arena<Source>();
        this.templates.sources.applications = new Arena<ObservedBody>();
    }

    intoSources(this: owned<Bodies>): Sources {
        const empty = new Sources();
        const retained = move(this.templates.sources);
        this.templates.sources = move(empty);
        return move(retained);
    }

    private pending: Pending;
    // The constants of bodies that are only checked.
    private hidden: Arena<Constant>;
    private templates: Templates;
    private bonds: Bonds;
    // The applications that the groups of the evaluation had without a value.
    private evaluated: List<Applied>;
    // The functions and applications that were found wrong. Another group says nothing more about them.
    private wrong: Keys;

    private stamps: mut<BodyStamps, stamps>;

    constructor(driver: DriverSource | null, stamps: mut<BodyStamps>) {
        this.stamps = stamps;
        this.pending = new Pending();
        this.hidden = new Arena<Constant>();
        this.templates = new Templates(driver);
        this.bonds = new Bonds();
        this.evaluated = createList<Applied>();
        this.wrong = new Keys();
    }

    private drain(
        this: mut<Bodies>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        constants: mut<Arena<Constant>>,
        literals: mut<PairIndex>,
        reports: mut<Reports>,
    ): boolean {
        let sound = true;
        while (this.pending.count() < demand.count()) {
            const first = demand.arrows.count();
            const key = demand.key(this.pending.count());
            if (key.made()) {
                let output = new BodyOutput(constants, this.stamps);
                const copies = generated(headers, demand, this.pending.count(), reports, output);
                if (copies === null) {
                    return false;
                }
                this.pending.add(first, direct(move(copies)));
                continue;
            }
            if (symbolic(demand.bindings, headers, key)) {
                // Only the thread rule asks for the definition of something generic. Its template has the answer.
                if (
                    !this.templates.require(demand.bindings, headers, key.declaration(), reports, this.stamps) ||
                    !this.bonds.define(
                        headers,
                        demand,
                        this.templates.at(key.declaration()),
                        this.pending.count(),
                        reports,
                    )
                ) {
                    return false;
                }
                this.pending.add(first, null);
                continue;
            }
            if (this.blamed(key)) {
                this.pending.add(first, null);
                sound = false;
                continue;
            }
            const before = reports.findingCount();
            let output = new ApplicationOutput(this.pending.count(), constants, literals);
            const bodies = this.templates.body(headers, demand, output, this.stamps, reports);
            if (reports.stopped()) {
                return false;
            }
            this.blame(key, before, reports);
            // A refused source never started a projection. Independent
            // definitions can still use their complete layouts for diagnostics.
            if (is<RefusedSource>(bodies)) {
                this.pending.add(first, null);
                continue;
            }
            // A failed projection can leave some of the caller's layouts without loan positions.
            // Collect other requests, but do not publish or verify an incomplete group.
            if (bodies === null) {
                sound = false;
            }
            this.pending.add(first, move(bodies));
        }
        return sound;
    }

    blamed(key: InstanceKey): boolean {
        return this.wrong.lookup(key) !== null;
    }

    // Notes that this one is wrong, if there is a finding since `before`. One that is dropped comes again.
    blame(this: mut<Bodies>, key: InstanceKey, before: uint32, reports: Reports): void {
        if (reports.findingCount() !== before && !reports.trying()) {
            this.wrong.intern(key);
        }
    }

    prove(
        this: mut<Bodies>,
        bindings: Bindings,
        headers: mut<Headers>,
        group: mut<Demand>,
        reports: mut<Reports>,
    ): boolean {
        return this.templates.prove(bindings, headers, group, reports, this.stamps);
    }

    // All request ids precede the first callee. Neither arrows nor calls can change their order.
    fragment(
        this: mut<Bodies>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        source: Source,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        const arrows = demand.arrows.count();
        let output = new BodyOutput(rows.constants, this.stamps);
        const body = source.translate(headers, demand, output, reports);
        if (body === null) {
            return false;
        }
        this.pending.add(arrows, direct(move(body)));
        return true;
    }

    select(this: mut<Bodies>, bindings: Bindings, headers: Headers): void {
        this.templates.sources.select(bindings, headers);
    }
    selected(): IdList<Declaration> {
        return this.templates.sources.selected();
    }
    applied(): boolean {
        return this.templates.sources.applied;
    }

    // A request that failed can have left bodies behind.
    begin(this: mut<Bodies>): void {
        this.templates.retain(false);
        this.pending = new Pending();
        this.bonds = new Bonds();
    }

    searchFragment(
        this: mut<Bodies>,
        search: mut<Activations>,
        headers: mut<Headers>,
        source: Source,
        reports: mut<Reports>,
    ): boolean {
        return search.fragment(headers, source, reports, this.stamps);
    }

    searchDefinition(
        this: mut<Bodies>,
        search: mut<Activations>,
        headers: mut<Headers>,
        id: DeclarationId,
        reports: mut<Reports>,
    ): boolean {
        return search.definition(headers, this.templates.sources.at(id), reports, this.stamps);
    }

    lowerOperand(
        this: mut<Bodies>,
        headers: mut<Headers>,
        group: mut<Demand>,
        operand: OperandSource,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): List<Body> | null {
        const fragment: borrow<Source | null> = operand.fragment;
        const input = operand.input;
        let output = new BodyOutput(rows.constants, this.stamps);
        if (fragment !== null) {
            return input.lower(headers, group, fragment.rows(), output, reports);
        }
        return input.lower(headers, group, this.templates.sources.at(input.owner).rows(), output, reports);
    }

    // The texts of a round, in this order. False if the work is refused, here and in the next two.
    texts(
        this: mut<Bodies>,
        headers: mut<Headers>,
        group: mut<Demand>,
        search: mut<Activations>,
        waiting: List<Waiting>,
        reports: mut<Reports>,
    ): boolean {
        let inputs = new SearchInputs(this.templates, this.stamps);
        return search.texts(headers, group, inputs, waiting, reports);
    }

    expand(
        this: mut<Bodies>,
        headers: mut<Headers>,
        group: mut<Demand>,
        search: mut<Activations>,
        reports: mut<Reports>,
    ): boolean {
        let inputs = new SearchInputs(this.templates, this.stamps);
        return search.expand(headers, group, inputs, reports);
    }

    expandAll(
        this: mut<Bodies>,
        headers: mut<Headers>,
        group: mut<Demand>,
        search: mut<Activations>,
        reports: mut<Reports>,
    ): boolean {
        let inputs = new SearchInputs(this.templates, this.stamps);
        return search.expandAll(headers, group, inputs, this.evaluated, reports);
    }

    // The places of `code` without a function. The findings of this search come again from the program.
    waiting(
        this: mut<Bodies>,
        roots: Roots,
        headers: mut<Headers>,
        progress: mut<Progress>,
        reports: mut<Reports>,
    ): List<Waiting> {
        this.templates.retain(true);
        reports.beginSearch(progress.instances);
        const quiet = reports.beginTrial();
        let inputs = new SearchInputs(this.templates, this.stamps);
        const found = waitingIn(roots, headers, inputs, progress, reports);
        reports.discardTrial(quiet);
        progress.instances = reports.endSearch();
        this.templates.sources.forgetRefused();
        this.templates.retain(false);
        return move(found);
    }

    // A function that `code` made. It is checked, and what it calls can have requests.
    add(this: mut<Bodies>, id: DeclarationId): void {
        this.templates.sources.mark(id);
    }

    appliedOperand(
        this: mut<Bodies>,
        headers: mut<Headers>,
        group: mut<Demand>,
        input: AppliedOperand,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        const first = group.arrows.count();
        const proof = this.templates.at(input.application.key.declaration());
        let closed = new Expansion(
            proof.operand(input.site),
            proof.shared,
            group.requested(input.root.position),
            this.stamps,
        );
        let literals = new PairIndex();
        let output = new ApplicationOutput(input.root.position, rows.constants, literals);
        const body = closed.build(headers, group, output, reports);
        if (body === null) {
            return false;
        }
        this.pending.add(first, move(body));
        return true;
    }

    // The evaluation is over.
    settle(this: mut<Bodies>): void {
        this.templates.forget();
        this.templates.sources.settled = true;
    }

    // What a group had to check without a value is checked again for the program.
    private note(this: mut<Bodies>, headers: Headers, group: Demand): void {
        for (let i: uint32 = 0; i < group.count(); i += 1) {
            const key = group.key(i);
            if (
                key.made() ||
                !generic(group.bindings, headers, key.declaration()) ||
                symbolic(group.bindings, headers, key)
            ) {
                continue;
            }
            // A private question or operand can share this key without being the callable instance.
            const instance = group.instance(key);
            if (instance === null || instance.position !== i) {
                continue;
            }
            const hook = group.layouts.hooked(key.declaration());
            if (!hook && (!this.has(key.declaration()) || !this.source(key.declaration()).rows().awaiting)) {
                continue;
            }
            appendRow(this.evaluated, new Applied(key, group.requested(i)));
        }
    }

    review(this: mut<Bodies>, headers: mut<Headers>, demand: mut<Demand>, index: uint32, reports: mut<Reports>): void {
        this.templates.review(headers, demand, index, reports, this.stamps);
    }

    keep(this: mut<Bodies>, id: DeclarationId, source: owned<Source>): void {
        this.templates.sources.keep(id, move(source));
    }

    refused(bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): void {
        checkRefused(bindings, tasks, this.templates.sources, reports);
    }

    has(id: DeclarationId): boolean {
        return this.templates.sources.has(id);
    }
    source(id: DeclarationId): borrow<Source, this> {
        return this.templates.sources.at(id);
    }

    operand(this: mut<Bodies>, first: uint32, group: owned<List<Body>>): void {
        this.pending.add(first, direct(move(group)));
    }

    // Failure aborts compilation. Only a successful group may pass this queue to another request.
    verifyRequests(
        this: mut<Bodies>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        const before = reports.findingCount();
        this.templates.retain(true);
        if (!this.publish(headers, demand, rows, reports)) {
            return false;
        }
        if (!this.complete(headers, demand, null, reports) || !demand.contracts(headers, reports)) {
            return false;
        }
        this.templates.retain(false);
        if (reports.findingCount() !== before) {
            return false;
        }
        if (!this.finish(before, headers, demand, null, rows, reports)) {
            return false;
        }
        this.pending = new Pending();
        this.bonds = new Bonds();
        if (reports.stopped() || reports.findingCount() !== before) {
            return false;
        }
        this.note(headers, demand);
        return true;
    }

    private publish(
        this: mut<Bodies>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        demand.includeError(headers);
        let literals = new PairIndex();
        if (!this.drain(headers, demand, rows.constants, literals, reports)) {
            return false;
        }
        this.pending.published = demand.close();
        demand.publish(headers, rows);
        if (reports.hasErrors()) {
            return true;
        }
        let workers = new Workers(headers, this.bonds, reports);
        return workers.prove(this.pending, rows, demand);
    }

    collect(
        this: mut<Bodies>,
        bindings: Bindings,
        headers: mut<Headers>,
        demand: mut<Demand>,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        if (!this.publish(headers, demand, rows, reports)) {
            return false;
        }
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (!headers.hasBody(bindings, id) || this.templates.has(id)) {
                continue;
            }
            if (demand.reserveDefinition(headers, id, reports) === null) {
                return false;
            }
        }
        for (let i: uint32 = 0; i < rowCount(this.evaluated); i += 1) {
            const row = rowAt(this.evaluated, i);
            demand.review(row.key, row.site, reports);
        }
        return this.complete(headers, demand, rows.constants, reports);
    }

    // A method can bring new types, and those have methods too. Their rows stay outside the published prefix.
    // The claims of all sources are answered once, with the program.
    private complete(
        this: mut<Bodies>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        published: Arena<Constant> | null,
        reports: mut<Reports>,
    ): boolean {
        let constants = new Arena<Constant>();
        let literals = new PairIndex();
        if (published !== null) {
            demand.answers.relocate(published, constants);
        }
        while (true) {
            if (
                !this.drain(headers, demand, constants, literals, reports) ||
                !headers.contained(demand.bindings, reports)
            ) {
                return false;
            }
            if (published !== null && !this.bonds.collect(headers, demand, reports)) {
                return false;
            }
            if (this.pending.count() === demand.count()) {
                break;
            }
        }
        this.hidden = move(constants);
        return true;
    }

    finish(
        this: mut<Bodies>,
        before: uint32,
        headers: Headers,
        demand: Demand,
        symbolic: Demand | null,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        const bindings: borrow<Bindings> = demand.bindings;
        const facts = new Facts(headers, demand);
        const effects = this.pending.effects(facts, rows.constants, this.hidden, false, reports);
        if (effects === null) {
            return false;
        }
        if (demand.symbolic || demand.early !== (symbolic === null)) {
            throw new Error("Wrong application table for verification");
        }
        let forms: Forms | null = null;
        if (symbolic !== null && this.templates.hasFinalProof(headers, symbolic)) {
            const proof = this.templates.proof(0);
            for (let i: uint32 = 0; i < bindings.count(); i += 1) {
                const method = bindings.declarationAt(i);
                if (!headers.hasBody(bindings, method) || !generic(bindings, headers, method)) {
                    continue;
                }
                const body = proof.root(method);
                const declared = proof.effects();
                rows.recordFailure(method, declared.doubtful(body) ? null : declared.fails(body));
            }
            forms = new Forms(this.pending, facts, effects, rows.constants, proof, symbolic, rows.proofOf);
        }
        const groups = new Groups(facts, effects);
        let demands = new Demands();
        let threads = new Threads();
        this.bonds.apply(threads);
        for (let i: uint32 = 0; i < demand.count(); i += 1) {
            const taken = this.pending.take(i);
            if (taken === null) {
                continue;
            }
            let open: Group = move(taken);
            const published = i < this.pending.published;
            const omissions = open.projected.omissions;
            const relocation = move(open.projected.relocation);
            open.projected.relocation = null;
            const code = groups.check(move(open), published ? rows.constants : this.hidden, demands, threads, reports);
            if (reports.stopped()) {
                return false;
            }
            if (symbolic !== null && code !== null && !demand.key(i).made()) {
                const method = demand.at(i);
                if (!generic(bindings, headers, method)) {
                    const body = new Id<InstanceKey>(i);
                    rows.recordFailure(method, effects.doubtful(body) ? null : effects.fails(body));
                }
            }
            if (code === null || !published || reports.findingCount() !== before) {
                continue;
            }
            if (
                reports.inspecting &&
                !demand.early &&
                !demand.key(i).made() &&
                this.templates.sources.applications !== null
            ) {
                const observed = new ObservedBody(i, demand.key(i), demand.header(i).signature, move(relocation), code);
                this.templates.sources.applications.add(move(observed));
            }
            deliver(bindings, facts, i, move(code), rows);
            if (omissions !== 0 && rows.omissions.insert(i, 0, omissions) !== null) {
                throw new Error("Duplicate template omission record");
            }
        }
        groups.convert(rows.constants, demands);
        // Whether a cleanup method lets an error out can depend on a value of the evaluation, so only the program says it.
        const last = this.templates.sources.settled;
        for (let i: uint32 = 0; i < demand.count(); i += 1) {
            if (last && !contained(demand, new Id<InstanceKey>(i), effects, reports)) {
                return false;
            }
        }
        if (!demands.solve(reports) || !threads.solve(reports)) {
            return false;
        }
        // Only the individual applications have a request site for a diagnostic.
        if (
            reports.findingCount() === before &&
            forms !== null &&
            symbolic !== null &&
            !forms.verify(facts, this.templates.proof(0), symbolic, this.stamps, rows, reports)
        ) {
            return false;
        }
        // Verification also visits unpublished template instances.
        // Publish only the restrictions on bodies of the checked program.
        const instances = rows.instances.count();
        for (let i: uint32 = 0; i < instances; i += 1) {
            if (threads.reason(new Id<InstanceKey>(i)) !== null) {
                rows.programThread.append(i);
            }
        }
        for (let i: uint32 = 0; i < rows.closures.count(); i += 1) {
            if (threads.reason(new Id<ClosureKey>(i)) !== null) {
                rows.programThread.append(instances + i);
            }
        }
        return true;
    }
}
