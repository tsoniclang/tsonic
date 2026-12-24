import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { AggregateConstant, type ConstantId, FilledConstant, ScalarConstant } from "../core/constant.js";
import { type InstanceId, InstanceKey } from "../core/key.js";
import { issueCONST03 } from "../diagnostics/codes.js";
import { chargeDependency } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { type ComputedText, computedText } from "../evaluate/computed.js";
import { codeOf } from "../evaluate/frame.js";
import { Machine } from "../evaluate/machine.js";
import { Escaped, NeededConstant, NeededInstance, Produced, Prohibited, Refused, Trail } from "../evaluate/outcome.js";
import { constantOf } from "../evaluate/result.js";
import { run } from "../evaluate/run.js";
import { type Declaration, type DeclarationId, spelling } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { Span } from "../source/span.js";
import { ModuleConstant } from "../syntax/declaration.js";
import type { NodeId } from "../syntax/node.js";
import type { TypeId } from "../types/type-rows.js";
import { kindBoolean } from "../types/domains.js";
import type { Scalar } from "../types/value.js";
import type { Bodies } from "./bodies.js";
import { Demand, demandGroup } from "./demand.js";
import { uncontained } from "./groups.js";
import { Evaluation } from "./evaluation.js";
import { compareValues } from "./fixed-values.js";
import { Initializers } from "./initializers.js";
import { type Asked, CallsAndClaims, OnlyCalls, PrivateGroup, Reached, requestsIn } from "./private.js";
import { argumentFailure, type Evaluations, failure } from "./outcomes.js";
import { ProgramRows } from "./program.js";
import { check, generic, request, symbolic } from "./translation.js";
import { textField, typesField } from "../typing/computed.js";
import { Answers } from "./answers.js";
import { Values, Writer } from "./values.js";
import type { Waiting } from "./waiting.js";

const plainData = "A constant of a module has numbers, texts, boolean, null, arrays, and classes and objects with only these. Make other values in a function.";

function rootAt(requests: PrivateGroup, position: uint32): InstanceId {
    const root = requests.root(position);
    if (root === null) throw new Error("Missing body of a request");
    return root;
}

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
    // The constant that the machine reached although its initializer is not checked, and the calls that led there.
    missing: DeclarationId | null;
    sites: List<Span>;
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly requests: borrow<PrivateGroup, requests>;
    private readonly bodies: borrow<Bodies, bodies>;
    // What the evaluation needs, in the order of the code.
    private calls: mut<Demand, calls>;
    private rows: ProgramRows;
    private results: Values;
    private failed: PairIndex;
    // The functions and applications in which the cause of a failure was found.
    private faulty: PairIndex;
    private active: PairIndex;
    private work: List<Running>;
    // The texts of `code`, each null after a finding.
    private computed: List<ComputedText | null>;

    constructor(bindings: Bindings, requests: PrivateGroup, bodies: Bodies, calls: mut<Demand>, rows: owned<ProgramRows>) {
        this.bodies = bodies;
        this.missing = null;
        this.sites = createList<Span>();
        this.bindings = bindings;
        this.calls = calls;
        this.requests = requests;
        this.results = new Values(rows.constants.count());
        this.rows = move(rows);
        this.failed = new PairIndex();
        this.faulty = new PairIndex();
        this.active = new PairIndex();
        this.work = createList<Running>();
        this.computed = createList<ComputedText | null>();
    }

    // An earlier request already paid for this value.
    private supply(this: mut<Execution>, headers: Headers, position: uint32): boolean {
        const term = position < this.requests.count() ? headers.term(this.requests.at(position)) : null;
        if (term === null) return false;
        const type = headers.types().staticDomain(term);
        if (type === null) throw new Error("Missing domain of an earlier value");
        const row = new ScalarConstant(type, headers.types().staticValue(term));
        const id = this.rows.constants.add(row);
        this.results.ready.insert(position, 0, id.position);
        return true;
    }

    refused(position: uint32): boolean { return this.failed.lookup(this.requests.whole(position), 0) !== null; }

    private name(position: uint32): Span {
        const syntax = this.bindings.syntax();
        const site = this.requests.site(this.bindings, position);
        return this.requests.isText(position) ? syntax.calleeSpan(site) : syntax.span(site);
    }

    // Gather the suspended calls only on failure. The machine stores a trail from the innermost operation out.
    private trace(this: mut<Execution>, headers: Headers, from: uint32, child: uint32, trail: mut<Trail>, reports: mut<Reports>): boolean {
        let waiting = child;
        for (let i = rowCount(this.work); i > from; i -= 1) {
            let parent = editRow(this.work, i - 1);
            const site = this.bindings.syntax().span(this.requests.site(this.bindings, parent.position));
            if (!reports.admitWork(chargeDependency, parent.machine.depth(), site)) return false;
            const input = new Evaluation(this.rows, headers.types(), rootAt(this.requests, parent.position), this.results.ready);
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
        if (this.refused(position)) return false;
        if (this.supply(headers, position)) return true;
        const whole = this.requests.whole(position);
        if (whole !== position) return this.start(headers, whole, site, reports);
        if (this.requests.root(position) === null) return this.absent(headers, position, reports);
        if (!reports.admitWork(chargeDependency, 1, this.bindings.syntax().span(site))) return false;
        const prior = this.active.insert(position, 0, rowCount(this.work));
        if (prior !== null) {
            const outer = rowAt(this.work, 0).position;
            const origin = this.requests.at(outer < this.requests.count() ? outer : position);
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

    // What was refused before says nothing again.
    private absent(this: mut<Execution>, headers: Headers, position: uint32, reports: mut<Reports>): boolean {
        const id = this.requests.at(position);
        if (this.requests.refused(id)) return false;
        let trail = new Trail();
        if (!this.trace(headers, 0, position, trail, reports)) return false;
        const syntax = this.bindings.syntax();
        for (let i = trail.count(); i > 0; i -= 1) appendRow(this.sites, syntax.span(trail.at(i - 1).node));
        this.missing = id;
        return false;
    }

    private discard(this: mut<Execution>, evaluations: mut<Evaluations>): void {
        while (rowCount(this.work) !== 0) {
            const pending = popRow(this.work);
            for (let i = pending.machine.depth(); i > 0; i -= 1) evaluations.account.leave();
            this.failed.insert(pending.position, 0, 0);
            this.active.pop();
        }
    }

    // What failed can be wrong with the values that are there by now. Then this stands instead of the failure.
    private again(this: mut<Execution>, headers: mut<Headers>, done: Running, result: Escaped, reports: mut<Reports>): boolean {
        const trail = done.machine.trail(result.trail);
        if (trail.count() === 0) return true;
        const node = trail.at(0).node;
        const before = reports.findingCount();
        for (let i: uint32 = 0; i < this.bindings.count(); i += 1) {
            const id = this.bindings.declarationAt(i);
            if (!this.contains(id, node)) continue;
            if (this.faulty.lookup(id.position, 0) !== null) return false;
            const start = reports.findingCount();
            if (this.bodies.has(id)) check(this.bindings, headers, id, reports);
            else if (this.requests.has(id)) request(this.bindings, headers, id, reports);
            this.blame(id, 0, start, reports);
        }
        if (reports.findingCount() === before && this.applications(headers, node, reports)) return false;
        // The code of an operand in a cleanup method is not a part of the method.
        const calls = done.position < this.requests.count() ? trail.count() : trail.count() - 1;
        for (let i: uint32 = 0; i < calls && reports.findingCount() === before; i += 1) {
            if (this.uncontained(trail.at(i).node, reports)) return false;
        }
        return !reports.stopped() && reports.findingCount() === before;
    }

    private contains(id: DeclarationId, node: NodeId): boolean {
        return node.position >= this.bindings.definition(id).position && node.position < this.bindings.extent(id);
    }

    // Notes that this is the place of a cause, if there is a finding since `start`.
    private blame(this: mut<Execution>, id: DeclarationId, application: uint32, start: uint32, reports: Reports): void {
        if (reports.findingCount() !== start) this.faulty.insert(id.position, application, 0);
    }

    // An instance can say what is wrong where its definition cannot. True if one has said it before.
    private applications(this: mut<Execution>, headers: mut<Headers>, node: NodeId, reports: mut<Reports>): boolean {
        let said = false;
        const count = this.calls.count();
        for (let i: uint32 = 0; i < count; i += 1) {
            // The operands of a function have its key.
            if (this.calls.answers.operand(new Id<InstanceKey>(i)) !== null) continue;
            const key = this.calls.key(i);
            if (!this.contains(key.declaration, node) || !generic(this.bindings, headers, key.declaration)) continue;
            if (symbolic(this.bindings, headers, key)) continue;
            if (this.faulty.lookup(key.declaration.position, i + 1) !== null) {
                said = true;
                continue;
            }
            const start = reports.findingCount();
            this.bodies.review(headers, this.calls, i, reports);
            this.blame(key.declaration, i + 1, start, reports);
        }
        return said;
    }

    // The error came out of this cleanup method. True if it was said before.
    private uncontained(this: mut<Execution>, node: NodeId, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.calls.count(); i += 1) {
            const id = this.calls.at(i);
            if (!this.calls.layouts.hooked(id) || !this.contains(id, node)) continue;
            if (this.faulty.lookup(id.position, 0) !== null) return true;
            const start = reports.findingCount();
            reports.report(uncontained(this.calls, id));
            this.blame(id, 0, start, reports);
            return false;
        }
        return false;
    }

    // A module that supplies a required generic operand is responsible for its own faults.
    private boundary(position: uint32): uint32 {
        if (this.requests.application(position) !== null) return rowCount(this.work);
        for (let i = rowCount(this.work); i > 0; i -= 1) {
            if (this.requests.application(rowAt(this.work, i - 1).position) !== null) return i;
        }
        return 0;
    }

    private stopped(this: mut<Execution>, headers: mut<Headers>, evaluations: Evaluations, done: Running,
        result: Prohibited | Escaped | Refused, reports: mut<Reports>): boolean {
        const position = done.position;
        this.failed.insert(position, 0, 0);
        if (is<Escaped>(result) && !this.again(headers, done, result, reports)) return false;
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
        const input = new Evaluation(this.rows, headers.types(), rootAt(this.requests, position), this.results.ready);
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
        // Nothing of an AST leaves the compiler, also not a reference to a type.
        const text = this.requests.isText(position);
        if (result.type === null || (!text && headers.leadsToAst(this.bindings, result.type))) {
            reports.report(Finding.plain(issueCONST03, site, null));
            this.failed.insert(position, 0, 0);
            return false;
        }
        if (text) {
            appendRow<ComputedText | null>(this.computed, computedText(done.machine, headers.types(), result, textField, typesField));
            return true;
        }
        const first = this.rows.constants.count();
        let output = new Writer(this.rows, headers.types());
        const value = constantOf(done.machine.memory, output, evaluations.account, result);
        if (is<Prohibited | Refused>(value)) {
            const node = this.bindings.definition(id);
            const data = syntax.production(node);
            if (is<Prohibited>(value) && value.trail === null && is<ModuleConstant>(data)) {
                reports.report(Finding.hinted(issueCONST03, primary, syntax.span(data.value.of(node)), plainData));
            } else evaluations.failed(syntax, site, done.machine, value, reports);
            this.failed.insert(position, 0, 0);
            return false;
        }
        this.results.ready.insert(position, 0, value.position);
        if (position >= this.requests.count()) {
            this.note(headers, position, value);
            // The parts of an object or an array need rows in the program.
            if (!is<AggregateConstant | FilledConstant>(this.rows.constants.at(value))) {
                this.results.hide(first, this.rows.constants.count());
            }
            return true;
        }
        if (this.bindings.isPattern(id)) this.distribute(headers, id, value);
        else this.answer(headers, id, value);
        return true;
    }

    private scalar(value: ConstantId): Scalar | null {
        const row = this.rows.constants.at(value);
        return is<ScalarConstant>(row) && (row.value.kind.numeric() || row.value.kind.same(kindBoolean)) ? row.value : null;
    }

    // An operand of a generic function has a value for each application. Every other one has this one value.
    private note(this: mut<Execution>, headers: mut<Headers>, position: uint32, value: ConstantId): void {
        const scalar = position === this.requests.end() ? null : this.scalar(value);
        if (scalar === null) return;
        if (this.requests.application(position) !== null) {
            this.calls.answers.learn(position, scalar.bits);
            return;
        }
        const term = headers.editTypes().constant(scalar);
        headers.learn(this.requests.site(this.bindings, position), term);
    }

    // A scalar is an answer for every later request.
    private answer(headers: mut<Headers>, id: DeclarationId, value: ConstantId): void {
        const scalar = this.scalar(value);
        if (scalar === null) return;
        // A pattern without a scalar for each name is evaluated for each request that comes to it.
        if (headers.term(id) !== null) return;
        const term = headers.editTypes().constant(scalar);
        headers.answer(id, term);
    }

    // Each name of a pattern gets the value of its field. The program does not have the record.
    private distribute(this: mut<Execution>, headers: mut<Headers>, whole: DeclarationId, value: ConstantId): void {
        const row = this.rows.constants.at(value);
        if (!is<AggregateConstant>(row)) throw new Error("Expected the record of a pattern");
        this.results.hide(value.position, value.position + 1);
        const syntax = this.bindings.syntax();
        for (let next = whole.position + 1; next < this.bindings.count(); next += 1) {
            const id = this.bindings.declarationAt(next);
            if (this.bindings.whole(id).same(id)) return;
            const number = headers.module(id);
            const field = headers.types().fieldPosition(row.type, spelling(syntax, this.bindings.nameNode(id)));
            if (number === null || field === null) throw new Error("Missing part of a pattern");
            const part = this.rows.pool.at(row.components, field);
            this.results.ready.insert(number, 0, part.position);
            this.answer(headers, id, part);
        }
    }

    // Runs one request, and everything that it reads.
    private request(this: mut<Execution>, headers: mut<Headers>, evaluations: mut<Evaluations>, position: uint32,
        reports: mut<Reports>): boolean {
        if (this.results.ready.lookup(position, 0) !== null || this.refused(position)) return true;
        const name = this.requests.site(this.bindings, position);
        if (!this.start(headers, position, name, reports)) return false;
        while (rowCount(this.work) !== 0) {
            if (!this.step(headers, evaluations, reports)) this.discard(evaluations);
            if (reports.stopped()) return false;
        }
        return true;
    }

    // Computes the texts of a round in their order. False if the work is refused.
    texts(this: mut<Execution>, headers: mut<Headers>, evaluations: mut<Evaluations>, count: uint32, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < count; i += 1) {
            const position = this.requests.text(i);
            this.request(headers, evaluations, position, reports);
            if (reports.stopped()) return false;
            if (this.missing !== null) throw new Error("Missing constant of a text");
            if (rowCount(this.computed) === i) appendRow<ComputedText | null>(this.computed, null);
        }
        return true;
    }

    takeTexts(this: owned<Execution>): List<ComputedText | null> {
        const empty = createList<ComputedText | null>();
        const found = move(this.computed);
        this.computed = move(empty);
        return move(found);
    }

    // The scalar of one request. Null if it has none, was refused, or reached a constant that is missing here.
    ask(this: mut<Execution>, headers: mut<Headers>, evaluations: mut<Evaluations>, position: uint32,
        reports: mut<Reports>): TypeId | null {
        if (!this.request(headers, evaluations, position, reports) || this.refused(position)) return null;
        const scalar = this.scalar(this.results.value(position));
        return scalar === null ? null : headers.editTypes().constant(scalar);
    }

    private outlined(position: uint32): boolean {
        const id = this.requests.at(position);
        return this.bindings.syntax().outlined(this.bindings.definition(id));
    }

    // The values of files that are not in the program come last.
    private requested(this: mut<Execution>, headers: mut<Headers>, evaluations: mut<Evaluations>, outlined: boolean,
        reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.requests.end(); i += 1) {
            if (this.requests.idle(i) || this.outlined(i) !== outlined) continue;
            if (!this.request(headers, evaluations, i, reports)) return false;
        }
        return true;
    }

    // The exported constants of a module are the same for all targets.
    forms(headers: Headers, reports: mut<Reports>): boolean {
        return compareValues(this.bindings, headers, this.rows, this.results, reports);
    }

    evaluate(this: mut<Execution>, headers: mut<Headers>, evaluations: mut<Evaluations>, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.requests.count(); i += 1) {
            if (this.requests.refused(this.requests.at(i))) this.failed.insert(this.requests.whole(i), 0, 0);
        }
        if (!this.requested(headers, evaluations, false, reports)) return false;
        this.results.close(this.rows.constants.count());
        if (!this.requested(headers, evaluations, true, reports)) return false;
        return !reports.hasErrors();
    }

    // Copying the value here leaves the constant table of an unused function untouched.
    answers(headers: Headers, rows: ProgramRows): Answers {
        let answers = new Answers();
        for (let i = this.requests.count(); i < this.requests.end(); i += 1) {
            if (headers.module(this.requests.at(i)) !== null || this.results.ready.lookup(i, 0) === null || this.outlined(i)) continue;
            const site = this.requests.site(this.bindings, i);
            const id = this.results.value(i);
            const inner = this.rows.constants.at(id);
            const value = is<AggregateConstant | FilledConstant>(inner) ? rows.constants.at(this.results.relocate(id)) : inner;
            const owner = this.requests.application(i);
            answers.add(site, value, owner === null ? null : owner.key);
        }
        return move(answers);
    }

    publish(this: mut<Execution>, headers: Headers, rows: mut<ProgramRows>): void {
        this.results.publish(this.bindings, headers, this.requests, this.rows, rows);
    }
}

// What a refused project still has: the functions that its constants can run, and whether the forms of its modules were compared.
export class Remains {
    readonly helpers: IdList<Declaration>;
    readonly formed: boolean;

    constructor(helpers: owned<IdList<Declaration>>, formed: boolean) {
        this.helpers = move(helpers);
        this.formed = formed;
    }
}

export class Constants {
    requests: Initializers;
    evaluations: Evaluations;

    constructor(evaluations: owned<Evaluations>) {
        this.requests = new Initializers();
        this.evaluations = move(evaluations);
    }

    // The texts of one round of `code`, each null after a finding. Null if none of them can run.
    texts(this: mut<Constants>, bindings: Bindings, headers: mut<Headers>, bodies: mut<Bodies>, reached: Reached,
        reports: mut<Reports>): List<ComputedText | null> | null {
        let demand = new Demand(bindings, demandGroup);
        let code = new ProgramRows();
        const nothing: Asked | null = null;
        let group = new PrivateGroup(bindings, this.requests, reached, nothing);
        if (!group.verify(headers, bodies, demand, code, reports)) return null;
        let execution = new Execution(bindings, group, bodies, demand, move(code));
        return execution.texts(headers, this.evaluations, group.textCount(), reports) ? move(execution).takeTexts() : null;
    }

    // What the constants of a refused project say for themselves.
    independent(this: mut<Constants>, bindings: Bindings, headers: mut<Headers>, bodies: mut<Bodies>, left: Remains,
        reports: mut<Reports>): void {
        let demand = new Demand(bindings, demandGroup);
        let code = new ProgramRows();
        let helpers = new IdList<Declaration>();
        for (let i: uint32 = 0; i < left.helpers.count(); i += 1) helpers.append(left.helpers.at(i));
        const applied = requestsIn(bindings, headers, helpers);
        const reached = new Reached(this.requests.ready(), move(helpers), applied, createList<Waiting>(), new OnlyCalls());
        const nothing: Asked | null = null;
        let group = new PrivateGroup(bindings, this.requests, reached, nothing);
        if (!group.verify(headers, bodies, demand, code, reports)) return;
        let execution = new Execution(bindings, group, bodies, demand, move(code));
        execution.evaluate(headers, this.evaluations, reports);
        if (left.formed && !reports.stopped()) execution.forms(headers, reports);
    }

    finish(this: mut<Constants>, demand: mut<Demand>, headers: mut<Headers>, bodies: mut<Bodies>, rows: mut<ProgramRows>,
        reports: mut<Reports>): boolean {
        let calls = new Demand(demand.bindings, demandGroup);
        let code = new ProgramRows();
        const reached = new Reached(this.requests.ready(), bodies.selected(), bodies.applied(), createList<Waiting>(), new CallsAndClaims());
        const nothing: Asked | null = null;
        let group = new PrivateGroup(demand.bindings, this.requests, reached, nothing);
        if (!group.verify(headers, bodies, calls, code, reports)) return false;
        if (group.end() === 0) {
            bodies.settle(headers, calls);
            return true;
        }
        let execution = new Execution(demand.bindings, group, bodies, calls, move(code));
        if (!execution.evaluate(headers, this.evaluations, reports)) return false;
        if (!execution.forms(headers, reports)) return false;
        execution.publish(headers, rows);
        demand.answers = execution.answers(headers, rows);
        if (!this.requests.review(demand.bindings, headers, reports)) return false;
        bodies.settle(headers, calls);
        return true;
    }
}
