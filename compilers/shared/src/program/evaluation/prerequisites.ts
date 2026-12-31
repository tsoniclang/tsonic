import { Application } from "../../diagnostics/made.js";
import { InstanceKey } from "../../core/storage/key.js";
import { appliedText } from "../types/type-text.js";
import type { Request } from "../../types/rows/environments.js";
import { noArguments, SelectedCall, StaticCalculation, StaticValue } from "../../types/rows/type-rows.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { issueCONST03, issueKIND01, issueKIND03 } from "../../diagnostics/codes.js";
import { chargeDependency } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports, TrialFindings } from "../../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import { bodyOf } from "../../names/bindings/locals.js";
import { evaluation } from "../../names/declarations/destructuring.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import {
    ConstantAnswer,
    Failed,
    Finished,
    type HeaderId,
    type HeaderTask,
    NeedCalculation,
    NeedConstant,
    NeedExpression,
    refinement,
    NeedHeader,
    PrerequisiteAnswer,
} from "../../signatures/inputs/inputs.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { ModuleConstant } from "../../syntax/nodes/declaration.js";
import { Unresolved } from "../../typing/rows/returned.js";
import type { Bodies } from "../search/bodies.js";
import {
    Entry,
    Found,
    Helper,
    Marks,
    Named,
    NeedMember,
    NeedResult,
    NeedType,
    origin,
    Path,
    Reach,
    signatureNeeded,
    siteOf,
    type Step,
    Useful,
} from "../templates/dependencies.js";
import { Early } from "./fragments.js";
import type { Initializers } from "../templates/initializers.js";
import type { Intact } from "../rows/intact.js";
import { decides, Needs, outlook, running } from "../templates/needs.js";
import { acceptsAnswer, type Evaluations } from "./outcomes.js";
import { Asked, groupOnlyCalls, Reached, requestsIn } from "./private.js";
import { ask, check, declareCheck, generic, Question, request } from "../applications/translation.js";
import type { Waiting } from "../search/waiting.js";
import { followMember, headersOf, unread, Walk } from "../search/walk.js";

const typing: uint32 = 0;
const asking: uint32 = 1;
const calculating: uint32 = 2;
const selecting: uint32 = 3;
const reading: uint32 = 4;

// Gives every source what it needs before its types are checked. A step reads its state again after its needs.
export class Order {
    private work: List<Step>;
    private path: Path;
    // The position on the path after a source that is being checked, or a value that is being asked for.
    private active: PairIndex;
    // What this walk has seen: declarations at its number, types at the number after it. Each request walks through
    // its own code.
    private followed: PairIndex;
    private walks: Uint32Vector;
    private serial: uint32;
    private constants: IdList<Declaration>;
    private helpers: IdList<Declaration>;
    private questions: List<Asked>;
    private answered: PairIndex;
    // The functions that were proposed in a circle.
    private tried: PairIndex;
    private evaluations: mut<Evaluations, evaluations>;
    private bodies: mut<Bodies, bodies>;
    private inputs: mut<Initializers, inputs>;
    // While headers are incomplete, a source also needs the members of the interfaces that are known by then.
    private joining: boolean;

    constructor(evaluations: mut<Evaluations>, bodies: mut<Bodies>, inputs: mut<Initializers>) {
        this.work = createList<Step>();
        this.path = new Path();
        this.active = new PairIndex();
        this.followed = new PairIndex();
        this.walks = new Uint32Vector(0xffff_ffff);
        this.serial = 0;
        this.constants = new IdList<Declaration>();
        this.helpers = new IdList<Declaration>();
        this.questions = createList<Asked>();
        this.answered = new PairIndex();
        this.tried = new PairIndex();
        this.evaluations = evaluations;
        this.bodies = bodies;
        this.inputs = inputs;
        this.joining = false;
    }
    private walk(): uint32 {
        const count = this.walks.count();
        return count === 0 ? 0 : this.walks.at(count - 1);
    }

    private marks(): Marks {
        return new Marks(
            this.active.count(),
            this.followed.count(),
            new Found(this.constants.count(), this.helpers.count()),
            this.walks.count(),
            rowCount(this.questions),
        );
    }

    private restore(this: mut<Order>, marks: Marks): void {
        while (this.active.count() > marks.active) {
            this.active.pop();
        }
        while (this.followed.count() > marks.followed) {
            this.followed.pop();
        }
        this.constants.truncate(marks.found.constants);
        this.helpers.truncate(marks.found.helpers);
        this.walks.truncate(marks.walks);
        while (rowCount(this.questions) > marks.sources) {
            popRow(this.questions);
        }
    }

    // Leaves a step with everything that was begun for it.
    private giveUp(this: mut<Order>, entry: Entry): boolean {
        while (rowCount(this.work) >= entry.depth) {
            popRow(this.work);
        }
        this.restore(entry.marks);
        return true;
    }

    private done(this: mut<Order>): boolean {
        popRow(this.work);
        return true;
    }

    // The step needs something that waits for the step.
    private blocked(
        this: mut<Order>,
        bindings: Bindings,
        id: DeclarationId | NodeId,
        first: uint32,
        reports: mut<Reports>,
    ): boolean {
        const spare = this.path.spare(first);
        if (spare !== null) {
            // If the check asks for one of them, it goes straight there. Proposed again, they would all come back each time.
            for (let i = spare; i < this.path.count(); i += 1) {
                const step = this.path.at(i).step;
                if (is<NeedResult>(step)) {
                    this.tried.insert(step.id.position, 0, 0);
                }
            }
            const entry: Entry = this.path.at(spare);
            return this.giveUp(entry);
        }
        if (!is<Id<Declaration>>(id)) {
            reports.report(Finding.plain(issueKIND01, bindings.syntax().span(id), null));
            return false;
        }
        return this.path.cycle(bindings, id, first, createList<Span>(), reports);
    }

    // Execution came to a constant that waits for this value.
    private unreached(bindings: Bindings, id: DeclarationId, calls: List<Span>, reports: mut<Reports>): boolean {
        const first = this.path.after(id) ?? this.active.lookup(id.position, typing) ?? this.path.count();
        return this.path.cycle(bindings, id, first, calls, reports);
    }

    private needs(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        id: DeclarationId,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const node = bindings.definition(id);
        const data = syntax.production(node);
        const body = is<ModuleConstant>(data) ? evaluation(syntax, node, data) : bodyOf(syntax, node);
        this.active.insert(id.position, typing, this.path.count());
        if (body !== null) {
            const end = bindings.extent(id);
            if (!reports.admitWork(chargeDependency, end - body.position, syntax.span(node))) {
                return false;
            }
            let needs = new Needs(id);
            needs.scan(bindings, tasks, body.position, end);
            needs.push(this.work);
        }
        const key = tasks.dependency(id);
        if (key !== null) {
            appendRow<Step>(this.work, new NeedHeader(node, key));
        }
        return true;
    }

    // The check has identified the declaration it needs. Resume after its signature is available.
    private wait(this: mut<Order>, tasks: HeaderTasks, open: Unresolved): boolean {
        appendRow<Step>(this.work, signatureNeeded(tasks, open.site, open.declaration));
        return true;
    }

    private members(bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        return !this.joining || (tasks.membersReady(bindings, reports) && !reports.hasErrors());
    }

    private helper(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        id: DeclarationId,
        entering: boolean,
        reports: mut<Reports>,
    ): boolean {
        const walk = this.walk();
        if (this.followed.lookup(id.position, walk) !== null) {
            return this.done();
        }
        if (tasks.refusedBody(id)) {
            return false;
        }
        if (!this.bodies.has(id)) {
            if (entering) {
                const first = this.active.lookup(id.position, typing);
                return first === null
                    ? this.needs(bindings, tasks, id, reports)
                    : this.blocked(bindings, id, first, reports);
            }
            if (!this.members(bindings, tasks, reports)) {
                return false;
            }
            let headers = tasks.view();
            const source = check(bindings, headers, id, reports);
            if (is<Unresolved>(source)) {
                return this.wait(tasks, source);
            }
            if (source === null) {
                return false;
            }
            this.bodies.keep(id, move(source));
            this.active.pop();
        }
        this.followed.insert(id.position, walk, 0);
        this.helpers.append(id);
        let headers = tasks.view();
        let code = new Walk(bindings, headers, this.inputs);
        return code.follow(this.bodies.source(id).body, this.work, reports);
    }

    // The body is checked with an open result, and the header gets the result that it gives. The checked body stays.
    private result(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        step: NeedResult,
        entering: boolean,
        reports: mut<Reports>,
    ): boolean {
        const id = step.id;
        if (tasks.at(id) !== null) {
            return this.done();
        }
        if (!tasks.waitsForResult(id)) {
            return step.proposed && this.done();
        }
        if (unread(bindings, id, step.site, reports)) {
            return false;
        }
        if (entering) {
            const first = this.active.lookup(id.position, typing);
            if (step.proposed && (first !== null || this.tried.lookup(id.position, 0) !== null)) {
                return this.done();
            }
            return first === null
                ? this.needs(bindings, tasks, id, reports)
                : this.blocked(bindings, id, first, reports);
        }
        if (!this.members(bindings, tasks, reports)) {
            return false;
        }
        let headers = tasks.view();
        const source = check(bindings, headers, id, reports);
        if (is<Unresolved>(source)) {
            return this.wait(tasks, source);
        }
        if (source === null) {
            return false;
        }
        const type = source.result();
        let returns = source.returns();
        this.bodies.keep(id, move(source));
        this.active.pop();
        return tasks.completeResult(bindings, id, type, move(returns), reports) && tasks.at(id) !== null && this.done();
    }

    private initializer(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        id: DeclarationId,
        entering: boolean,
        reports: mut<Reports>,
    ): boolean {
        if (entering) {
            if (this.inputs.refused(id)) {
                return false;
            }
            const first = this.active.lookup(id.position, typing);
            return first === null
                ? this.needs(bindings, tasks, id, reports)
                : this.blocked(bindings, id, first, reports);
        }
        if (!this.members(bindings, tasks, reports)) {
            return false;
        }
        let headers = tasks.view();
        const source = request(bindings, headers, id, reports);
        if (is<Unresolved>(source)) {
            return this.wait(tasks, source);
        }
        if (source === null) {
            return false;
        }
        const type = source.result();
        const owner = bindings.associated(id);
        if (owner === null) {
            this.inputs.keep(id, move(source));
        } else {
            const receiver = headers.typeAt(bindings.definition(owner));
            const operation = new SelectedCall(id, receiver, noArguments, "");
            const term = headers.editTypes().computation(new StaticCalculation(operation, noArguments, type));
            headers.editTypes().calculations.locate(term, bindings.definition(id));
            headers.answer(id, term);
        }
        if (bindings.isPattern(id)) {
            tasks.inferParts(bindings, id, type);
        } else if (!tasks.resolved(bindings.syntax(), id)) {
            tasks.inferConstant(bindings.syntax(), id, type);
        }
        this.active.pop();
        return true;
    }

    private reach(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        step: Reach,
        entering: boolean,
        reports: mut<Reports>,
    ): boolean {
        const id = step.id;
        const walk = this.walk();
        // The requests of the project run again, also those of a constant that has its value.
        const known = tasks.term(id) !== null && (walk !== 0 || !this.inputs.has(id));
        if (known || this.followed.lookup(id.position, walk) !== null) {
            return this.done();
        }
        if (step.site !== null && this.inputs.refused(id)) {
            return this.done();
        }
        if (!this.inputs.has(id)) {
            return this.initializer(bindings, tasks, id, entering, reports);
        }
        this.followed.insert(id.position, walk, 0);
        this.constants.append(id);
        let headers = tasks.view();
        let code = new Walk(bindings, headers, this.inputs);
        return code.follow(this.inputs.source(id).body, this.work, reports);
    }

    // The headers of the parts come first. One that is still missing after that was refused.
    private named(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        step: Named,
        entering: boolean,
        reports: mut<Reports>,
    ): boolean {
        const position = step.type.position;
        const walk = this.walk() + 1;
        if (this.followed.lookup(position, walk) !== null) {
            return this.done();
        }
        if (entering) {
            const before = rowCount(this.work);
            headersOf(bindings, tasks, step, this.work);
            if (rowCount(this.work) !== before) {
                return true;
            }
        }
        this.followed.insert(position, walk, 0);
        let headers = tasks.view();
        let code = new Walk(bindings, headers, this.inputs);
        return code.parts(step, this.work, reports);
    }

    // What this request has reached since it began.
    private reached(bindings: Bindings, tasks: mut<HeaderTasks>, marks: Marks, waiting: owned<List<Waiting>>): Reached {
        let constants = new IdList<Declaration>();
        for (let i = marks.found.constants; i < this.constants.count(); i += 1) {
            constants.append(this.constants.at(i));
        }
        let helpers = new IdList<Declaration>();
        for (let i = marks.found.helpers; i < this.helpers.count(); i += 1) {
            helpers.append(this.helpers.at(i));
        }
        const headers = tasks.view();
        const applied = requestsIn(bindings, headers, helpers);
        return new Reached(move(constants), move(helpers), applied, move(waiting), groupOnlyCalls);
    }

    // What the texts of one round of `code` can run. Null after a finding.
    texts(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        waiting: List<Waiting>,
        reports: mut<Reports>,
    ): Reached | null {
        this.begin();
        const marks = this.marks();
        let rows = createList<Waiting>();
        for (let i: uint32 = 0; i < rowCount(waiting); i += 1) {
            const row = rowAt(waiting, i);
            appendRow(rows, row);
            let steps = createList<Step>();
            let headers = tasks.view();
            let code = new Walk(bindings, headers, this.inputs);
            if (!code.text(this.bodies.source(row.owner).rows(), row, steps, reports)) {
                return null;
            }
            while (rowCount(steps) !== 0) {
                if (!this.run(bindings, tasks, popRow(steps), reports)) {
                    return null;
                }
            }
        }
        return this.reached(bindings, tasks, marks, move(rows));
    }

    private begin(this: mut<Order>): void {
        this.serial += 2;
        this.walks.append(this.serial);
    }

    private constant(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        step: NeedConstant | Useful,
        entering: boolean,
        reports: mut<Reports>,
    ): boolean {
        const id = is<Useful>(step) ? step.id : step.constant;
        if (tasks.term(id) !== null) {
            return this.done();
        }
        const entry = this.path.top();
        if (entering) {
            const first = this.active.lookup(id.position, asking);
            if (first !== null) {
                return this.blocked(bindings, id, first, reports);
            }
            if (this.inputs.refused(id)) {
                return is<Useful>(step) && this.inputs.has(id) && this.done();
            }
            this.begin();
            this.active.insert(id.position, asking, this.path.count());
            appendRow<Step>(this.work, new Reach(null, bindings.whole(id)));
            appendRow<Step>(this.work, new NeedType(null, bindings.whole(id)));
            return true;
        }
        if (!decides(tasks.types(), tasks.declaredType(bindings.syntax(), id))) {
            if (is<Useful>(step)) {
                return this.giveUp(entry);
            }
            const syntax = bindings.syntax();
            const input = bindings.staticInput(step.site);
            const binder = input === null ? null : input.binder;
            reports.report(
                Finding.plain(issueKIND03, syntax.span(step.site), binder === null ? null : syntax.span(binder)),
            );
            return false;
        }
        const reached = this.reached(bindings, tasks, entry.marks, createList<Waiting>());
        const nothing: Asked | null = null;
        let early = new Early(bindings, reached, nothing, id);
        let headers = tasks.view();
        const term = early.value(headers, this.bodies, this.inputs, this.evaluations, reports);
        if (reports.stopped() || !early.sound) {
            return false;
        }
        const missing = early.missing;
        if (term === null && missing === null) {
            for (let i: uint32 = 0; i < early.failed.count(); i += 1) {
                this.inputs.fail(early.failed.at(i));
            }
            this.inputs.fail(id);
        }
        if (term !== null || is<Useful>(step)) {
            return this.giveUp(entry);
        }
        return missing !== null && this.unreached(bindings, missing, early.sites, reports);
    }

    // The question itself comes before the calls in it.
    private wording(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        step: Question,
        reports: mut<Reports>,
    ): boolean {
        const entry = this.path.top();
        if (!this.members(bindings, tasks, reports)) {
            return false;
        }
        let headers = tasks.view();
        const source = ask(bindings, headers, step, reports);
        if (is<Unresolved>(source)) {
            return this.wait(tasks, source);
        }
        if (reports.stopped()) {
            return false;
        }
        if (source === null) {
            this.answered.insert(step.node.position, step.key(), 0);
            return this.giveUp(entry);
        }
        const known = source.scalar();
        if (known !== null) {
            const term = headers.editTypes().constant(known);
            if (!step.record(bindings, headers, term, reports)) {
                return false;
            }
            this.answered.insert(step.node.position, step.key(), 0);
            return this.giveUp(entry);
        }
        let code = new Walk(bindings, headers, this.inputs);
        if (!code.follow(source.body, this.work, reports)) {
            return false;
        }
        appendRow(
            this.questions,
            new Asked(step.owner, step.node, move(source), step.request === null ? null : step.request.site),
        );
        return true;
    }

    private question(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        step: Question,
        entering: boolean,
        reports: mut<Reports>,
    ): boolean {
        const node = step.node;
        if (step.answered(tasks.view())) {
            return this.done();
        }
        if (this.answered.lookup(node.position, step.key()) !== null) {
            return this.done();
        }
        const entry = this.path.top();
        if (entering) {
            const syntax = bindings.syntax();
            const subject =
                step.request !== null && bindings.associated(step.owner) !== null
                    ? bindings.definition(step.owner)
                    : node;
            const end = syntax.subtreeEnd(subject);
            if (!reports.admitWork(chargeDependency, end - subject.position, syntax.span(node))) {
                return false;
            }
            if (step.request === null && outlook(bindings, tasks, node, step.needed) === running) {
                this.answered.insert(node.position, step.key(), 0);
                return this.done();
            }
            this.begin();
            if (step.request !== null) {
                const cycle = this.active.insert(step.request.term.position, calculating, this.path.count());
                if (cycle !== null) {
                    return this.blocked(bindings, step.owner, cycle, reports);
                }
            } else if (step.needed) {
                const first = this.active.insert(node.position, selecting, this.path.count());
                if (first !== null) {
                    return this.blocked(bindings, node, first, reports);
                }
            }
            let needs = new Needs(step.owner);
            needs.question(bindings, tasks, step, subject, end);
            needs.push(this.work);
            return true;
        }
        if (rowCount(this.questions) === entry.marks.sources) {
            return this.wording(bindings, tasks, step, reports);
        }
        const asked = popRow(this.questions);
        const reached = this.reached(bindings, tasks, entry.marks, createList<Waiting>());
        let early = new Early(bindings, reached, asked, null);
        // The ordinary request has the same findings again.
        const quiet: TrialFindings | null = step.needed ? null : reports.beginTrial();
        let headers = tasks.view();
        const term = early.value(headers, this.bodies, this.inputs, this.evaluations, reports);
        if (quiet !== null) {
            reports.discardTrial(quiet);
        }
        if (reports.stopped() || (step.needed && !early.sound)) {
            return false;
        }
        this.answered.insert(node.position, step.key(), 0);
        const missing = early.missing;
        if (term === null && step.needed) {
            if (missing !== null) {
                return this.unreached(bindings, missing, early.sites, reports);
            }
            for (let i: uint32 = 0; i < early.failed.count(); i += 1) {
                this.inputs.fail(early.failed.at(i));
            }
            if (reports.hasErrors()) {
                return false;
            }
        }
        if (term !== null) {
            if (!step.record(bindings, headers, term, reports)) {
                return false;
            }
        }
        return this.giveUp(entry);
    }

    private header(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        id: HeaderId,
        entering: boolean,
        reports: mut<Reports>,
    ): boolean {
        const state = tasks.state(id);
        if (is<Failed>(state)) {
            return false;
        }
        if (is<Finished>(state)) {
            if (!entering) {
                this.active.pop();
            }
            return this.done();
        }
        if (entering) {
            const key = reading + this.walk();
            const first = this.active.insert(id.position, key, this.path.count());
            if (first !== null) {
                return this.blocked(bindings, state.site(), first, reports);
            }
        }
        const need = state.input;
        let answer: HeaderId | ConstantAnswer | null = null;
        if (is<NeedHeader>(need)) {
            if (is<Finished>(tasks.state(need.header))) {
                answer = need.header;
            }
        } else if (is<NeedExpression>(need)) {
            const term = tasks.view().learned(need.site);
            if (term !== null) {
                answer = new ConstantAnswer(need.owner, term);
            } else if (refinement(bindings, need.owner) !== null && bindings.staticInput(need.site) === null) {
                if (!tasks.prepareRefinement(bindings, need.owner, reports)) {
                    return false;
                }
                let headers = tasks.view();
                const selected = declareCheck(bindings, headers, need.site, refinement(bindings, need.owner), reports);
                if (is<Unresolved>(selected)) {
                    return this.wait(tasks, selected);
                }
                return selected;
            } else if (this.answered.lookup(need.site.position, 0) !== null) {
                if (reports.findingCount() === 0) {
                    reports.report(Finding.plain(issueKIND03, bindings.syntax().span(need.site), null));
                }
                return false;
            }
        } else if (is<NeedCalculation>(need)) {
            const term = tasks.types().calculations.answer(need.request.term);
            if (term !== null) {
                answer = new ConstantAnswer(need.request.environment.owner, term);
            } else if (this.answered.lookup(need.request.node.position, need.request.term.position + 1) !== null) {
                reports.report(Finding.plain(issueKIND03, need.request.site, null));
                return false;
            }
        } else {
            if (bindings.associated(need.constant) !== null && tasks.term(need.constant) === null) {
                appendRow<Step>(this.work, new NeedType(need.site, need.constant));
                return true;
            }
            const term = tasks.constantInput(bindings, need);
            if (bindings.computedExtent(need.site) && term === null) {
                if (this.answered.lookup(need.site.position, 0) !== null) {
                    reports.report(Finding.plain(issueKIND03, bindings.syntax().span(need.site), null));
                    return false;
                }
                appendRow<Step>(
                    this.work,
                    new Question(need.site, bindings.ownerOf(need.site) ?? need.constant, true, null),
                );
                return true;
            }
            if (term !== null) {
                answer = new ConstantAnswer(need.constant, term);
            }
        }
        if (answer === null) {
            appendRow<Step>(this.work, need);
            return true;
        }
        const reply = new PrerequisiteAnswer(state, answer);
        return !is<Failed>(tasks.complete(bindings, id, reply, reports));
    }

    private step(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        next: Step,
        entering: boolean,
        reports: mut<Reports>,
    ): boolean {
        if (is<NeedExpression | NeedCalculation>(next)) {
            const task = is<NeedExpression>(next)
                ? new Question(next.site, next.owner, true, null)
                : Question.required(bindings, next.request);
            popRow(this.work);
            this.path.leave();
            appendRow<Step>(this.work, task);
            return true;
        }
        if (is<NeedHeader>(next)) {
            return this.header(bindings, tasks, next.header, entering, reports);
        }
        if (is<NeedResult>(next)) {
            return this.result(bindings, tasks, next, entering, reports);
        }
        if (is<Helper>(next)) {
            return (
                !unread(bindings, next.id, next.site, reports) &&
                this.helper(bindings, tasks, next.id, entering, reports)
            );
        }
        if (is<Question>(next)) {
            return this.question(bindings, tasks, next, entering, reports);
        }
        if (is<Reach>(next)) {
            return this.reach(bindings, tasks, next, entering, reports);
        }
        if (is<Named>(next)) {
            return this.named(bindings, tasks, next, entering, reports);
        }
        if (is<NeedMember>(next)) {
            return followMember(bindings, tasks, next, this.work, reports);
        }
        if (is<NeedConstant | Useful>(next)) {
            return this.constant(bindings, tasks, next, entering, reports);
        }
        if (this.inputs.has(next.id) || (bindings.associated(next.id) !== null && tasks.term(next.id) !== null)) {
            return this.done();
        }
        return this.initializer(bindings, tasks, next.id, entering, reports);
    }

    private explain(
        bindings: Bindings,
        headers: Headers,
        request: Request,
        start: uint32,
        reports: mut<Reports>,
    ): void {
        let current = request.path;
        if (current === null || start === reports.findingCount()) {
            return;
        }
        const reader = request.site.key().instance;
        let calls = createList<Application>();
        while (current !== null) {
            const step = headers.types().calculations.path(current);
            const key = new InstanceKey(step.owner, step.receiver, step.inputs, null);
            appendRow(calls, new Application(appliedText(bindings, headers, key, reader), step.site));
            current = step.caller;
        }
        reports.attachApplications(start, move(calls));
    }

    drain(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        while (true) {
            const request = tasks.editTypes().calculations.next();
            if (request === null) {
                return true;
            }
            const before = reports.findingCount();
            if (tasks.types().calculations.answer(request.term) !== null) {
                if (!acceptsAnswer(bindings, tasks.view(), request, reports)) {
                    this.explain(bindings, tasks.view(), request, before, reports);
                    return false;
                }
                continue;
            }
            if (
                is<StaticValue>(tasks.types().at(request.term).shape) ||
                tasks.types().open(request.term) ||
                (!request.requireTrue && request.environment.actuals.open)
            ) {
                continue;
            }
            const step = Question.required(bindings, request);
            if (
                bindings.associated(step.owner) !== null &&
                !this.run(bindings, tasks, new NeedType(step.node, step.owner), reports)
            ) {
                return false;
            }
            if (!this.run(bindings, tasks, step, reports) || reports.hasErrors()) {
                this.explain(bindings, tasks.view(), request, before, reports);
                return false;
            }
            if (!step.answered(tasks.view())) {
                reports.report(Finding.plain(issueCONST03, request.site, null));
                return false;
            }
            if (!acceptsAnswer(bindings, tasks.view(), request, reports)) {
                this.explain(bindings, tasks.view(), request, before, reports);
                return false;
            }
        }
    }

    private run(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        root: Step,
        reports: mut<Reports>,
    ): boolean {
        appendRow<Step>(this.work, root);
        while (rowCount(this.work) !== 0) {
            const depth = rowCount(this.work);
            const next: Step = rowAt(this.work, depth - 1);
            const site = siteOf(next);
            const charged = site === null ? origin(bindings, next) : bindings.syntax().span(site);
            if (!reports.admitWork(chargeDependency, 1, charged)) {
                return false;
            }
            const marks = this.marks();
            const entering = this.path.enter(new Entry(depth, next, marks));
            tasks.editTypes().calculations.resolving = true;
            const done = this.step(bindings, tasks, next, entering, reports);
            tasks.editTypes().calculations.resolving = false;
            const dependency = tasks.types().calculations.blocked;
            if (dependency !== null) {
                tasks.editTypes().calculations.blocked = null;
                reports.resume();
                const question = Question.required(bindings, dependency);
                if (this.answered.lookup(question.node.position, question.key()) !== null) {
                    reports.report(Finding.plain(issueCONST03, dependency.site, null));
                    return false;
                }
                appendRow<Step>(this.work, question);
                if (bindings.associated(question.owner) !== null) {
                    appendRow<Step>(this.work, new NeedType(question.node, question.owner));
                }
                continue;
            }
            if (!done && !this.recovered(tasks, reports)) {
                return false;
            }
            while (this.path.count() !== 0 && this.path.top().depth > rowCount(this.work)) {
                this.path.leave();
            }
        }
        return true;
    }

    // What failed was only proposed. It has its own finding, and what proposed it goes on without it.
    private recovered(this: mut<Order>, tasks: mut<HeaderTasks>, reports: Reports): boolean {
        const proposal = reports.stopped() ? null : this.path.proposal();
        if (proposal === null) {
            return false;
        }
        this.path.refuse(proposal, tasks, this.inputs);
        const entry: Entry = this.path.at(proposal);
        return this.giveUp(entry);
    }

    private abandon(this: mut<Order>, tasks: mut<HeaderTasks>): void {
        this.path.refuse(0, tasks, this.inputs);
        while (rowCount(this.work) !== 0) {
            popRow(this.work);
        }
        while (this.path.count() !== 0) {
            this.path.leave();
        }
        this.restore(new Marks(0, 0, new Found(0, 0), 0, 0));
    }

    headers(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        const pending = tasks.needsEvaluation();
        if (!this.further(bindings, tasks, 0, reports)) {
            return false;
        }
        for (let i: uint32 = 0; i < tasks.argumentCount(); i += 1) {
            const need = tasks.argument(i);
            const consumer = tasks.consumer(need.site);
            if (consumer !== null) {
                this.active.insert(consumer, typing, 0);
            }
            if (!this.run(bindings, tasks, need, reports)) {
                return false;
            }
            if (consumer !== null) {
                this.active.pop();
            }
        }
        for (let i: uint32 = 0; i < tasks.types().calculations.checks.count(); i += 1) {
            const node = tasks.types().calculations.checks.at(i);
            while (true) {
                let headers = tasks.view();
                const result = declareCheck(bindings, headers, node, null, reports);
                if (!is<Unresolved>(result)) {
                    if (!result) {
                        return false;
                    }
                    break;
                }
                const dependency = signatureNeeded(tasks, result.site, result.declaration);
                if (!this.run(bindings, tasks, dependency, reports)) {
                    return false;
                }
            }
        }
        return this.drain(bindings, tasks, reports) && (!pending || tasks.validate(bindings, reports));
    }

    // The headers from this task on, all or those of a group of texts of `code`.
    further(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        first: uint32,
        reports: mut<Reports>,
    ): boolean {
        this.joining = true;
        for (let i = first; i < tasks.taskCount(); i += 1) {
            const key = new Id<HeaderTask>(i);
            const state = tasks.state(key);
            if (is<Finished>(state)) {
                continue;
            }
            if (is<Failed>(state) || !this.run(bindings, tasks, new NeedHeader(state.site(), key), reports)) {
                return false;
            }
        }
        return true;
    }

    // The type of every initializer and every result. After a finding only what is still intact gets one.
    types(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        intact: Intact | null,
        reports: mut<Reports>,
    ): boolean {
        this.abandon(tasks);
        this.joining = false;
        for (let i: uint32 = 0; bindings.hasAssociated() && i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (bindings.associated(id) === null || tasks.term(id) !== null) {
                continue;
            }
            if (!this.run(bindings, tasks, new NeedType(null, id), reports)) {
                return false;
            }
        }
        for (let i: uint32 = 0; i < this.inputs.count(); i += 1) {
            const id = this.inputs.at(i);
            if (intact !== null && !intact.whole(id)) {
                this.inputs.fail(id);
            }
        }
        for (let i: uint32 = 0; i < this.inputs.count(); i += 1) {
            const id = this.inputs.at(i);
            if (this.inputs.refused(id) || this.inputs.has(id) || !this.inputs.asked(id)) {
                continue;
            }
            if (this.run(bindings, tasks, new NeedType(null, bindings.whole(id)), reports)) {
                continue;
            }
            if (reports.stopped()) {
                return false;
            }
            this.abandon(tasks);
        }
        return this.results(bindings, tasks, intact, reports);
    }

    // Also of the functions that nobody calls. The files for all targets that are not in force are left out.
    private results(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        intact: Intact | null,
        reports: mut<Reports>,
    ): boolean {
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (!tasks.waitsForResult(id) || bindings.syntax().outlined(bindings.definition(id))) {
                continue;
            }
            if (intact !== null && !intact.whole(id)) {
                tasks.refuseBody(id);
            } else if (!this.run(bindings, tasks, new NeedResult(null, id, false), reports)) {
                if (reports.stopped()) {
                    return false;
                }
                this.abandon(tasks);
            }
        }
        return true;
    }

    // The code that the initializers can run.
    initializers(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.inputs.count(); i += 1) {
            const id = this.inputs.at(i);
            if (this.inputs.refused(id) || !this.inputs.asked(id)) {
                continue;
            }
            if (!this.run(bindings, tasks, new Reach(null, bindings.whole(id)), reports)) {
                return false;
            }
        }
        return true;
    }

    // The functions that were followed since the last failure.
    followedHelpers(): IdList<Declaration> {
        let result = new IdList<Declaration>();
        for (let i: uint32 = 0; i < this.helpers.count(); i += 1) {
            result.append(this.helpers.at(i));
        }
        return move(result);
    }

    select(this: mut<Order>, bindings: Bindings, headers: Headers): void {
        this.bodies.select(bindings, headers);
    }

    // The functions that are checked before the constants of the project run.
    functions(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        let roots = this.bodies.selected();
        const headers = tasks.view();
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (headers.hasBody(bindings, id) && (bindings.hasAssociated() || generic(bindings, headers, id))) {
                roots.append(id);
            }
        }
        return this.follow(bindings, tasks, roots, reports) && this.drain(bindings, tasks, reports);
    }

    // Checks these functions, with everything that they need before. A refused one does not stop the others.
    follow(
        this: mut<Order>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        roots: IdList<Declaration>,
        reports: mut<Reports>,
    ): boolean {
        let sound = true;
        for (let i: uint32 = 0; i < roots.count(); i += 1) {
            if (this.run(bindings, tasks, new Helper(null, roots.at(i)), reports)) {
                continue;
            }
            if (reports.stopped()) {
                return false;
            }
            this.abandon(tasks);
            sound = false;
        }
        return sound;
    }
}
