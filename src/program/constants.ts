import { PairIndex } from "../base/pair-index.js";
import { AggregateConstant, FilledConstant, ScalarConstant } from "../core/constant.js";
import { issueCONST03 } from "../diagnostics/codes.js";
import { chargeDependency } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { codeOf } from "../evaluate/frame.js";
import { Machine } from "../evaluate/machine.js";
import { Escaped, NeededConstant, NeededInstance, Produced, Prohibited, Refused, Trail } from "../evaluate/outcome.js";
import { constantOf } from "../evaluate/result.js";
import { run } from "../evaluate/run.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { Span } from "../source/span.js";
import { ModuleConstant } from "../syntax/declaration.js";
import type { NodeId } from "../syntax/node.js";
import type { TypeId } from "../types/type-rows.js";
import { kindBoolean } from "../types/domains.js";
import type { Bodies } from "./bodies.js";
import { Demand } from "./demand.js";
import { Evaluation } from "./evaluation.js";
import type { Initializers } from "./initializers.js";
import { argumentFailure, type Evaluations, failure } from "./outcomes.js";
import { ProgramRows } from "./program.js";
import { unwritten } from "../typing/context.js";
import { Bounds } from "../typing/bounds.js";
import { Results } from "./bounds.js";
import { Answers } from "./answers.js";
import { Values, Writer } from "./values.js";

class Running {
    readonly position: uint32;
    machine: Machine;

    constructor(position: uint32) {
        this.position = position;
        this.machine = new Machine();
    }
}

function current(machine: Machine, source: Evaluation): NodeId {
    const id = machine.current;
    if (id === null) throw new Error("Expected a suspended read");
    const code = codeOf(source, machine.frame().code);
    return code.body.rows.operations.at(id).origin.node;
}

// A suspended machine owns its frames. No borrow of code, a type or a value survives a call of run.
export class Execution {
    early: TypeId | null;
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly requests: borrow<Initializers, requests>;
    private rows: ProgramRows;
    private results: Values;
    private failed: PairIndex;
    private active: PairIndex;
    private work: List<Running>;

    constructor(bindings: Bindings, requests: Initializers, rows: owned<ProgramRows>) {
        this.early = null;
        this.bindings = bindings;
        this.requests = requests;
        this.results = new Values(rows.constants.count());
        this.rows = move(rows);
        this.failed = new PairIndex();
        this.active = new PairIndex();
        this.work = createList<Running>();
    }

    // A previous request for a header input already paid for its evaluation.
    private previous(this: mut<Execution>, headers: Headers): void {
        for (let i: uint32 = 0; i < this.requests.count(); i += 1) {
            const owner = this.requests.at(i);
            if (this.requests.refused(owner)) {
                this.failed.insert(i, 0, 0);
                continue;
            }
            const term = headers.term(owner);
            if (term === null) continue;
            const type = headers.types().staticDomain(term);
            if (type === null) throw new Error("Missing domain of a header input");
            const row = new ScalarConstant(type, headers.types().staticValue(term));
            const id = this.rows.constants.add(row);
            this.results.ready.insert(i, 0, id.position);
        }
    }

    private name(position: uint32): Span {
        const site = this.requests.site(this.bindings, position);
        return this.bindings.syntax().span(site);
    }

    // Gather the suspended calls only on failure. The machine stores a trail from the innermost operation out.
    private trace(this: mut<Execution>, headers: Headers, from: uint32, child: uint32, trail: mut<Trail>, reports: mut<Reports>): boolean {
        let waiting = child;
        for (let i = rowCount(this.work); i > from; i -= 1) {
            let parent = editRow(this.work, i - 1);
            const site = this.bindings.syntax().span(this.requests.site(this.bindings, parent.position));
            if (!reports.admitWork(chargeDependency, parent.machine.depth(), site)) return false;
            const input = new Evaluation(this.rows, headers.types(), this.requests.root(parent.position), this.results.ready);
            const id = parent.machine.keepTrail(input);
            const path = parent.machine.trail(id);
            for (let j: uint32 = 0; j < path.count(); j += 1) {
                const origin = path.at(j);
                if (j === 0 && waiting >= this.requests.count()) continue;
                trail.add(origin);
            }
            waiting = parent.position;
        }
        return true;
    }

    private start(this: mut<Execution>, headers: Headers, position: uint32, site: NodeId, reports: mut<Reports>): boolean {
        if (this.failed.lookup(position, 0) !== null) return false;
        if (!reports.admitWork(chargeDependency, 1, this.bindings.syntax().span(site))) return false;
        const prior = this.active.insert(position, 0, rowCount(this.work));
        if (prior !== null) {
            const origin = this.requests.at(rowAt(this.work, 0).position);
            const application = this.requests.application(position);
            const primary = application === null ? this.bindings.syntax().span(this.bindings.nameNode(origin)) : this.name(position);
            let trail = new Trail();
            if (!this.trace(headers, prior, position, trail, reports)) return false;
            const before = reports.findingCount();
            reports.report(failure(this.bindings.syntax(), primary, trail, null));
            if (application !== null) application.attach(before, reports);
            return false;
        }
        appendRow(this.work, new Running(position));
        return true;
    }

    private discard(this: mut<Execution>, evaluations: mut<Evaluations>): void {
        while (rowCount(this.work) !== 0) {
            const pending = popRow(this.work);
            for (let i = pending.machine.depth(); i > 0; i -= 1) evaluations.account.leave();
            this.failed.insert(pending.position, 0, 0);
            this.active.pop();
        }
    }

    private checked(headers: Headers, position: uint32, reports: mut<Reports>): boolean {
        const results = new Results(this.requests, this.rows, this.results, 0);
        const bounds = new Bounds(this.bindings.syntax(), headers.types(), results);
        return this.requests.checked(position, bounds, reports);
    }

    bounds(headers: Headers, bodies: Bodies, reports: mut<Reports>): boolean {
        const results = new Results(this.requests, this.rows, this.results, 0);
        const syntax = this.bindings.syntax();
        if (!bodies.bounds(new Bounds(syntax, headers.types(), results), reports)) return false;
        for (let i = this.requests.count(); i < this.requests.end(); i += 1) {
            const owner = this.requests.application(i);
            if (owner === null || owner.first !== i) continue;
            const applied = new Results(this.requests, this.rows, this.results, i + 1);
            const bounds = new Bounds(syntax, headers.types(), applied);
            const before = reports.findingCount();
            if (bounds.check(bodies.source(owner.key.declaration).rows(), reports)) continue;
            owner.attach(before, reports);
            return false;
        }
        return true;
    }

    // A module that supplies a required generic operand is responsible for its own faults.
    private boundary(position: uint32): uint32 {
        if (this.requests.application(position) !== null) return rowCount(this.work);
        for (let i = rowCount(this.work); i > 0; i -= 1) {
            if (this.requests.application(rowAt(this.work, i - 1).position) !== null) return i;
        }
        return 0;
    }

    private stopped(this: mut<Execution>, headers: Headers, evaluations: Evaluations, done: Running,
        result: Prohibited | Escaped | Refused, reports: mut<Reports>): boolean {
        const position = done.position;
        this.failed.insert(position, 0, 0);
        if (is<Escaped>(result) && !this.checked(headers, position, reports)) return false;
        const application = this.requests.application(position);
        const before = reports.findingCount();
        const first = this.boundary(position);
        if (is<Escaped>(result) && first < rowCount(this.work)) {
            const primary = this.name(rowAt(this.work, first).position);
            let trail = new Trail();
            const here = done.machine.trail(result.trail);
            for (let i: uint32 = 0; i < here.count(); i += 1) trail.add(here.at(i));
            if (!this.trace(headers, first, position, trail, reports)) return false;
            reports.report(failure(this.bindings.syntax(), primary, trail, result));
        } else {
            const syntax = this.bindings.syntax();
            const owner = this.requests.at(position);
            const demanded = rowCount(this.work) !== 0 && headers.module(owner) !== null;
            const site = demanded ? syntax.span(this.bindings.nameNode(owner)) : this.name(position);
            const blocked = is<Prohibited>(result) ? argumentFailure(this.requests, syntax, site, done.machine, result) : null;
            if (blocked === null) evaluations.failed(syntax, site, done.machine, result, reports);
            else reports.report(move(blocked));
        }
        if (application !== null) application.attach(before, reports);
        return false;
    }

    private step(this: mut<Execution>, headers: mut<Headers>, evaluations: mut<Evaluations>, reports: mut<Reports>): boolean {
        const syntax = this.bindings.syntax();
        const last = rowCount(this.work) - 1;
        let active = editRow(this.work, last);
        const position = active.position;
        const id = this.requests.at(position);
        const site = syntax.span(this.requests.site(this.bindings, position));
        const input = new Evaluation(this.rows, headers.types(), this.requests.root(position), this.results.ready);
        const result = run(active.machine, input, evaluations.account);
        if (is<NeededInstance>(result)) throw new Error("Missing instance after closing initializer calls");
        if (is<NeededConstant>(result)) {
            const read = current(active.machine, input);
            return this.start(headers, result.constant.position, read, reports);
        }
        const primary = this.name(rowAt(this.work, 0).position);
        const done = popRow(this.work);
        this.active.pop();
        if (!is<Produced>(result)) return this.stopped(headers, evaluations, done, result, reports);
        if (result.type === null) {
            reports.report(Finding.plain(issueCONST03, site, null));
            this.failed.insert(position, 0, 0);
            return false;
        }
        const first = this.rows.constants.count();
        let output = new Writer(this.rows, headers.types());
        const value = constantOf(done.machine.memory, output, evaluations.account, result);
        if (is<Prohibited | Refused>(value)) {
            const node = this.bindings.definition(id);
            const data = syntax.production(node);
            if (is<Prohibited>(value) && value.trail === null && is<ModuleConstant>(data)) {
                reports.report(Finding.plain(issueCONST03, primary, syntax.span(data.value.of(node))));
            } else evaluations.failed(syntax, site, done.machine, value, reports);
            this.failed.insert(position, 0, 0);
            return false;
        }
        this.results.ready.insert(position, 0, value.position);
        if (position >= this.requests.count()) {
            this.results.hide(first, this.rows.constants.count());
            return true;
        }
        const row = this.rows.constants.at(value);
        if (is<ScalarConstant>(row) && (row.value.kind.numeric() || row.value.kind.same(kindBoolean))) {
            const term = headers.editTypes().constant(row.value);
            if (headers.module(id) === null) this.early = term;
            else headers.answer(id, term);
        }
        return true;
    }

    evaluate(this: mut<Execution>, headers: mut<Headers>, evaluations: mut<Evaluations>, reports: mut<Reports>): boolean {
        this.previous(headers);
        for (let i: uint32 = 0; i < this.requests.end(); i += 1) {
            if (this.results.ready.lookup(i, 0) !== null || this.failed.lookup(i, 0) !== null) continue;
            const name = this.requests.site(this.bindings, i);
            if (!this.start(headers, i, name, reports)) return false;
            while (rowCount(this.work) !== 0) {
                if (!this.step(headers, evaluations, reports)) this.discard(evaluations);
                if (reports.stopped()) return false;
            }
        }
        for (let i: uint32 = 0; i < this.requests.count(); i += 1) {
            if (this.failed.lookup(i, 0) === null && !this.checked(headers, i, reports)) return false;
        }
        return !reports.hasErrors();
    }

    // Copying the value here leaves the constant table of an unused function untouched.
    answers(headers: Headers): Answers {
        let answers = new Answers();
        for (let i = this.requests.count(); i < this.requests.end(); i += 1) {
            if (headers.module(this.requests.at(i)) !== null) continue;
            const site = this.requests.site(this.bindings, i);
            const id = this.results.value(i);
            const value = this.rows.constants.at(id);
            if (is<AggregateConstant | FilledConstant>(value)) return unwritten(site);
            const owner = this.requests.application(i);
            answers.add(site, value, owner === null ? null : owner.key);
        }
        return move(answers);
    }

    publish(this: mut<Execution>, headers: Headers, rows: mut<ProgramRows>): void {
        this.results.publish(this.bindings, headers, this.requests, this.rows, rows);
    }
}

export class Constants {
    private requests: Initializers;
    private evaluations: Evaluations;

    constructor(requests: owned<Initializers>, evaluations: owned<Evaluations>) {
        this.requests = move(requests);
        this.evaluations = move(evaluations);
    }

    independent(this: mut<Constants>, bindings: Bindings, headers: mut<Headers>, bodies: mut<Bodies>,
        reports: mut<Reports>): void {
        let group = new Demand(bindings, false);
        let code = new ProgramRows();
        if (!this.requests.verify(headers, bodies, group, code, reports)) return;
        let execution = new Execution(bindings, this.requests, move(code));
        execution.evaluate(headers, this.evaluations, reports);
    }

    finish(this: mut<Constants>, demand: mut<Demand>, headers: mut<Headers>, bodies: mut<Bodies>, rows: mut<ProgramRows>,
        reports: mut<Reports>): boolean {
        let group = new Demand(demand.bindings, false);
        let code = new ProgramRows();
        if (!this.requests.verify(headers, bodies, group, code, reports)) return false;
        if (this.requests.end() === 0) return true;
        let execution = new Execution(demand.bindings, this.requests, move(code));
        if (!execution.evaluate(headers, this.evaluations, reports)) return false;
        if (!execution.bounds(headers, bodies, reports)) return false;
        execution.publish(headers, rows);
        demand.answers = execution.answers(headers);
        return true;
    }
}
