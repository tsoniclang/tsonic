import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { issueCONST01, issueCONST02, issueKIND03, issueLINK08 } from "../diagnostics/codes.js";
import { chargeDependency } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports, TrialFindings } from "../diagnostics/reports.js";
import { type Declaration, type DeclarationId, spelling } from "../names/declaration.js";
import { bodyOf } from "../names/locals.js";
import { evaluation } from "../names/destructuring.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { HeaderTasks } from "../signatures/headers.js";
import { ConstantAnswer, Failed, Finished, type HeaderId, type HeaderTask, NeedConstant, NeedHeader,
    PrerequisiteAnswer } from "../signatures/inputs.js";
import { circularResult } from "../signatures/results.js";
import type { Span } from "../source/span.js";
import { ModuleConstant, Routine } from "../syntax/declaration.js";
import type { NodeId } from "../syntax/node.js";
import { Local } from "../syntax/statement.js";
import { Unresolved } from "../typing/returned.js";
import type { Bodies } from "./bodies.js";
import { Entry, Found, Helper, Marks, Named, NeedResult, NeedType, Path, Question, Reach, siteOf, type Step, Useful } from "./dependencies.js";
import { Early } from "./fragments.js";
import type { Initializers } from "./initializers.js";
import type { Intact } from "./intact.js";
import { decides, Needs, outlook, running } from "./needs.js";
import type { Evaluations } from "./outcomes.js";
import { Asked, Reached, requestsIn } from "./private.js";
import { ask, check, generic, request, written } from "./translation.js";
import { headersOf, Walk } from "./walk.js";

const typing: uint32 = 0;
const asking: uint32 = 1;

// A constant of a file for all targets calls a function of such a file. Its body does not count, so it cannot run.
function unread(bindings: Bindings, id: DeclarationId, site: NodeId | null, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    if (site === null || !syntax.outlined(bindings.definition(id))) return false;
    const name = bindings.nameNode(id);
    reports.report(Finding.named(issueLINK08, syntax.span(site), spelling(syntax, name), syntax.span(name)));
    return true;
}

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
        return new Marks(this.active.count(), this.followed.count(), new Found(this.constants.count(), this.helpers.count()),
            this.walks.count(), rowCount(this.questions));
    }

    private restore(this: mut<Order>, marks: Marks): void {
        while (this.active.count() > marks.active) this.active.pop();
        while (this.followed.count() > marks.followed) this.followed.pop();
        this.constants.truncate(marks.found.constants);
        this.helpers.truncate(marks.found.helpers);
        this.walks.truncate(marks.walks);
        while (rowCount(this.questions) > marks.sources) popRow(this.questions);
    }

    // Leaves a step with everything that was begun for it.
    private giveUp(this: mut<Order>, entry: Entry): boolean {
        while (rowCount(this.work) >= entry.depth) popRow(this.work);
        this.restore(entry.marks);
        return true;
    }

    private done(this: mut<Order>): boolean {
        popRow(this.work);
        return true;
    }

    private cycle(bindings: Bindings, id: DeclarationId, first: uint32, calls: List<Span>, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const site = syntax.span(bindings.nameNode(id));
        if (!reports.admitWork(chargeDependency, this.path.count() - first + rowCount(calls), site)) return false;
        let sites = createList<Span>();
        for (let i = first; i < this.path.count(); i += 1) {
            const use = siteOf(this.path.at(i).step);
            if (use !== null) appendRow(sites, syntax.span(use));
        }
        for (let i: uint32 = 0; i < rowCount(calls); i += 1) appendRow(sites, rowAt(calls, i));
        const result = rowCount(calls) === 0 ? this.path.result(first) : null;
        if (result !== null) {
            circularResult(bindings, is<Routine>(syntax.production(bindings.definition(id))) ? id : result, sites, reports);
            return false;
        }
        const code = rowCount(calls) === 0 && this.path.inferred(first) ? issueCONST01 : issueCONST02;
        if (rowCount(sites) === 0) {
            reports.report(Finding.plain(code, site, null));
            return false;
        }
        let rest = createList<Span>();
        for (let i: uint32 = 1; i < rowCount(sites); i += 1) appendRow(rest, rowAt(sites, i));
        reports.report(Finding.traced(code, site, rowAt(sites, 0), move(rest)));
        return false;
    }

    // The step needs something that waits for the step.
    private blocked(this: mut<Order>, bindings: Bindings, id: DeclarationId, first: uint32, reports: mut<Reports>): boolean {
        const spare = this.path.spare(first);
        if (spare !== null) {
            // If the check asks for one of them, it goes straight there. Proposed again, they would all come back each time.
            for (let i = spare; i < this.path.count(); i += 1) {
                const step = this.path.at(i).step;
                if (is<NeedResult>(step)) this.tried.insert(step.id.position, 0, 0);
            }
            const entry = this.path.at(spare);
            return this.giveUp(entry);
        }
        return this.cycle(bindings, id, first, createList<Span>(), reports);
    }

    // Execution came to a constant that waits for this value.
    private unreached(bindings: Bindings, id: DeclarationId, calls: List<Span>, reports: mut<Reports>): boolean {
        const first = this.path.after(id) ?? this.active.lookup(id.position, typing) ?? this.path.count();
        return this.cycle(bindings, id, first, calls, reports);
    }

    private needs(this: mut<Order>, bindings: Bindings, tasks: HeaderTasks, id: DeclarationId, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const node = bindings.definition(id);
        const data = syntax.production(node);
        const body = is<ModuleConstant>(data) ? evaluation(syntax, node, data) : bodyOf(syntax, node);
        this.active.insert(id.position, typing, this.path.count());
        if (body !== null) {
            const end = bindings.extent(id);
            if (!reports.admitWork(chargeDependency, end - body.position, syntax.span(node))) return false;
            let needs = new Needs(id);
            needs.scan(bindings, tasks, body.position, end);
            needs.push(this.work);
        }
        const key = tasks.dependency(id);
        if (key !== null) appendRow<Step>(this.work, new NeedHeader(node, key));
        return true;
    }

    // The check came to a function that has no result yet. It begins again when there is one.
    private wait(this: mut<Order>, open: Unresolved): boolean {
        appendRow<Step>(this.work, new NeedResult(open.site, open.declaration, false));
        return true;
    }

    private members(bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        return !this.joining || (tasks.membersReady(bindings, reports) && !reports.hasErrors());
    }

    private helper(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, id: DeclarationId, entering: boolean,
        reports: mut<Reports>): boolean {
        const walk = this.walk();
        if (this.followed.lookup(id.position, walk) !== null) return this.done();
        if (!this.bodies.has(id)) {
            if (entering) {
                const first = this.active.lookup(id.position, typing);
                return first === null ? this.needs(bindings, tasks, id, reports) : this.blocked(bindings, id, first, reports);
            }
            if (!this.members(bindings, tasks, reports)) return false;
            let headers = tasks.view();
            const source = check(bindings, headers, id, reports);
            if (is<Unresolved>(source)) return this.wait(source);
            if (source === null) return false;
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
    private result(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, step: NeedResult, entering: boolean,
        reports: mut<Reports>): boolean {
        const id = step.id;
        if (tasks.at(id) !== null) return this.done();
        if (!tasks.waitsForResult(id)) return step.proposed && this.done();
        if (unread(bindings, id, step.site, reports)) return false;
        if (entering) {
            const first = this.active.lookup(id.position, typing);
            if (step.proposed && (first !== null || this.tried.lookup(id.position, 0) !== null)) return this.done();
            return first === null ? this.needs(bindings, tasks, id, reports) : this.blocked(bindings, id, first, reports);
        }
        if (!this.members(bindings, tasks, reports)) return false;
        let headers = tasks.view();
        const source = check(bindings, headers, id, reports);
        if (is<Unresolved>(source)) return this.wait(source);
        if (source === null) return false;
        const type = source.result();
        let returns = source.returns();
        this.bodies.keep(id, move(source));
        this.active.pop();
        return tasks.completeResult(bindings, id, type, move(returns), reports) && tasks.at(id) !== null && this.done();
    }

    private initializer(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, id: DeclarationId, entering: boolean,
        reports: mut<Reports>): boolean {
        if (entering) {
            if (this.inputs.refused(id)) return false;
            const first = this.active.lookup(id.position, typing);
            return first === null ? this.needs(bindings, tasks, id, reports) : this.blocked(bindings, id, first, reports);
        }
        if (!this.members(bindings, tasks, reports)) return false;
        let headers = tasks.view();
        const source = request(bindings, headers, id, reports);
        if (is<Unresolved>(source)) return this.wait(source);
        if (source === null) return false;
        const type = source.result();
        this.inputs.keep(id, move(source));
        if (bindings.isPattern(id)) tasks.inferParts(bindings, id, type);
        else if (!tasks.resolved(bindings.syntax(), id)) tasks.inferConstant(bindings.syntax(), id, type);
        this.active.pop();
        return true;
    }

    private reach(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, step: Reach, entering: boolean,
        reports: mut<Reports>): boolean {
        const id = step.id;
        const walk = this.walk();
        // The requests of the project run again, also those of a constant that has its value.
        const known = tasks.term(id) !== null && (walk !== 0 || !this.inputs.has(id));
        if (known || this.followed.lookup(id.position, walk) !== null) return this.done();
        if (step.site !== null && this.inputs.refused(id)) return this.done();
        if (!this.inputs.has(id)) return this.initializer(bindings, tasks, id, entering, reports);
        this.followed.insert(id.position, walk, 0);
        this.constants.append(id);
        let headers = tasks.view();
        let code = new Walk(bindings, headers, this.inputs);
        return code.follow(this.inputs.source(id).body, this.work, reports);
    }

    // The headers of the parts come first. One that is still missing after that was refused.
    private named(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, step: Named, entering: boolean,
        reports: mut<Reports>): boolean {
        const position = step.type.position;
        const walk = this.walk() + 1;
        if (this.followed.lookup(position, walk) !== null) return this.done();
        if (entering) {
            const before = rowCount(this.work);
            headersOf(bindings, tasks, step, this.work);
            if (rowCount(this.work) !== before) return true;
        }
        this.followed.insert(position, walk, 0);
        let headers = tasks.view();
        let code = new Walk(bindings, headers, this.inputs);
        return code.parts(step, this.work, reports);
    }

    // What this request has reached since it began.
    private reached(bindings: Bindings, tasks: mut<HeaderTasks>, marks: Marks): Reached {
        let constants = new IdList<Declaration>();
        for (let i = marks.found.constants; i < this.constants.count(); i += 1) constants.append(this.constants.at(i));
        let helpers = new IdList<Declaration>();
        for (let i = marks.found.helpers; i < this.helpers.count(); i += 1) helpers.append(this.helpers.at(i));
        const headers = tasks.view();
        const applied = requestsIn(bindings, headers, helpers);
        return new Reached(move(constants), move(helpers), applied, false);
    }

    private begin(this: mut<Order>): void {
        this.serial += 2;
        this.walks.append(this.serial);
    }

    private constant(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, step: NeedConstant | Useful,
        entering: boolean, reports: mut<Reports>): boolean {
        const id = is<Useful>(step) ? step.id : step.constant;
        if (tasks.term(id) !== null) return this.done();
        const entry = this.path.top();
        if (entering) {
            const first = this.active.lookup(id.position, asking);
            if (first !== null) return this.blocked(bindings, id, first, reports);
            if (this.inputs.refused(id)) return is<Useful>(step) && this.done();
            this.begin();
            this.active.insert(id.position, asking, this.path.count());
            appendRow<Step>(this.work, new Reach(null, bindings.whole(id)));
            appendRow<Step>(this.work, new NeedType(null, bindings.whole(id)));
            return true;
        }
        if (!decides(tasks, tasks.declaredType(bindings.syntax(), id))) {
            if (is<Useful>(step)) return this.giveUp(entry);
            const syntax = bindings.syntax();
            const input = bindings.staticInput(step.site);
            const binder = input === null ? null : input.binder;
            reports.report(Finding.plain(issueKIND03, syntax.span(step.site), binder === null ? null : syntax.span(binder)));
            return false;
        }
        const reached = this.reached(bindings, tasks, entry.marks);
        const nothing: Asked | null = null;
        let early = new Early(bindings, reached, nothing, id);
        let headers = tasks.view();
        const term = early.value(headers, this.bodies, this.inputs, this.evaluations, reports);
        if (reports.stopped() || !early.sound) return false;
        const missing = early.missing;
        if (term === null && missing === null) {
            for (let i: uint32 = 0; i < early.failed.count(); i += 1) this.inputs.fail(early.failed.at(i));
            this.inputs.fail(id);
        }
        if (term !== null || is<Useful>(step)) return this.giveUp(entry);
        return missing !== null && this.unreached(bindings, missing, early.sites, reports);
    }

    // The question itself comes before the calls in it.
    private wording(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, step: Question, reports: mut<Reports>): boolean {
        const entry = this.path.top();
        if (!this.members(bindings, tasks, reports)) return false;
        let headers = tasks.view();
        const source = ask(bindings, headers, step.owner, step.node, reports);
        if (is<Unresolved>(source)) return this.wait(source);
        if (reports.stopped()) return false;
        if (source === null) {
            this.answered.insert(step.node.position, 0, 0);
            return this.giveUp(entry);
        }
        const known = source.scalar();
        if (known !== null) {
            const term = headers.editTypes().constant(known);
            headers.learn(step.node, term);
            this.answered.insert(step.node.position, 0, 0);
            return this.giveUp(entry);
        }
        let code = new Walk(bindings, headers, this.inputs);
        if (!code.follow(source.body, this.work, reports)) return false;
        appendRow(this.questions, new Asked(step.owner, step.node, move(source)));
        return true;
    }

    private question(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, step: Question, entering: boolean,
        reports: mut<Reports>): boolean {
        const node = step.node;
        if (this.answered.lookup(node.position, 0) !== null) return this.done();
        const entry = this.path.top();
        if (entering) {
            const syntax = bindings.syntax();
            const end = syntax.subtreeEnd(node);
            if (!reports.admitWork(chargeDependency, end - node.position, syntax.span(node))) return false;
            if (outlook(bindings, tasks, node) === running) {
                this.answered.insert(node.position, 0, 0);
                return this.done();
            }
            this.begin();
            const data = syntax.production(node);
            const first = is<Local>(data) ? data.value.of(node).position : node.position;
            let needs = new Needs(step.owner);
            needs.scan(bindings, tasks, first, end);
            needs.locals(bindings, first, end, step.needed);
            needs.push(this.work);
            return true;
        }
        if (rowCount(this.questions) === entry.marks.sources) return this.wording(bindings, tasks, step, reports);
        const asked = popRow(this.questions);
        const reached = this.reached(bindings, tasks, entry.marks);
        let early = new Early(bindings, reached, asked, null);
        // The ordinary request has the same findings again.
        const quiet: TrialFindings | null = step.needed ? null : reports.beginTrial();
        let headers = tasks.view();
        const term = early.value(headers, this.bodies, this.inputs, this.evaluations, reports);
        if (quiet !== null) reports.discardTrial(quiet);
        if (reports.stopped() || (step.needed && !early.sound)) return false;
        this.answered.insert(node.position, 0, 0);
        const missing = early.missing;
        if (term === null && step.needed) {
            if (missing !== null) return this.unreached(bindings, missing, early.sites, reports);
            if (reports.hasErrors()) return false;
        }
        if (term !== null) tasks.learn(node, term);
        return this.giveUp(entry);
    }

    private header(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, id: HeaderId, reports: mut<Reports>): boolean {
        const state = tasks.state(id);
        if (is<Failed>(state)) return false;
        if (is<Finished>(state)) return this.done();
        const need = state.input;
        let answer: HeaderId | ConstantAnswer | null = null;
        if (is<NeedHeader>(need)) {
            if (is<Finished>(tasks.state(need.header))) answer = need.header;
        } else {
            const term = tasks.term(need.constant);
            if (term !== null) answer = new ConstantAnswer(need.constant, term);
        }
        if (answer === null) {
            appendRow<Step>(this.work, need);
            return true;
        }
        const reply = new PrerequisiteAnswer(state, answer);
        return !is<Failed>(tasks.complete(bindings, id, reply, reports));
    }

    private step(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, next: Step, entering: boolean,
        reports: mut<Reports>): boolean {
        if (is<NeedHeader>(next)) return this.header(bindings, tasks, next.header, reports);
        if (is<NeedResult>(next)) return this.result(bindings, tasks, next, entering, reports);
        if (is<Helper>(next)) return !unread(bindings, next.id, next.site, reports) && this.helper(bindings, tasks, next.id, entering, reports);
        if (is<Question>(next)) return this.question(bindings, tasks, next, entering, reports);
        if (is<Reach>(next)) return this.reach(bindings, tasks, next, entering, reports);
        if (is<Named>(next)) return this.named(bindings, tasks, next, entering, reports);
        if (is<NeedConstant>(next)) return this.constant(bindings, tasks, next, entering, reports);
        if (is<Useful>(next)) return this.constant(bindings, tasks, next, entering, reports);
        if (this.inputs.has(next.id)) return this.done();
        return this.initializer(bindings, tasks, next.id, entering, reports);
    }

    private run(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, root: Step, reports: mut<Reports>): boolean {
        appendRow<Step>(this.work, root);
        while (rowCount(this.work) !== 0) {
            const depth = rowCount(this.work);
            const next: Step = rowAt(this.work, depth - 1);
            const site = siteOf(next);
            const charged = site === null ? this.origin(bindings, next) : bindings.syntax().span(site);
            if (!reports.admitWork(chargeDependency, 1, charged)) return false;
            const marks = this.marks();
            const entering = this.path.enter(new Entry(depth, next, marks));
            if (!this.step(bindings, tasks, next, entering, reports) && !this.recovered(tasks, reports)) return false;
            while (this.path.count() !== 0 && this.path.top().depth > rowCount(this.work)) this.path.leave();
        }
        return true;
    }

    // What failed was only proposed. It has its own finding, and what proposed it goes on without it.
    private recovered(this: mut<Order>, tasks: mut<HeaderTasks>, reports: Reports): boolean {
        const proposal = reports.stopped() ? null : this.path.proposal();
        if (proposal === null) return false;
        this.fail(tasks, proposal);
        const entry = this.path.at(proposal);
        return this.giveUp(entry);
    }

    private origin(bindings: Bindings, step: Step): Span {
        const syntax = bindings.syntax();
        if (is<Question>(step)) return syntax.span(step.node);
        if (is<Named>(step)) return syntax.span(step.site);
        if (is<Helper>(step)) return syntax.span(bindings.nameNode(step.id));
        if (is<Reach>(step)) return syntax.span(bindings.nameNode(step.id));
        if (is<NeedType>(step)) return syntax.span(bindings.nameNode(step.id));
        if (is<NeedResult>(step)) return syntax.span(bindings.nameNode(step.id));
        throw new Error("Step without a site");
    }

    // The initializers and functions that waited for the failed one have no type either.
    private fail(this: mut<Order>, tasks: mut<HeaderTasks>, first: uint32): void {
        for (let i = this.path.count(); i > first; i -= 1) {
            const step = this.path.at(i - 1).step;
            if (is<NeedResult>(step) && tasks.waitsForResult(step.id)) tasks.refuseResult(step.id);
            const id = this.path.constant(i - 1);
            if (id !== null) this.inputs.fail(id);
        }
    }

    private abandon(this: mut<Order>, tasks: mut<HeaderTasks>): void {
        this.fail(tasks, 0);
        while (rowCount(this.work) !== 0) popRow(this.work);
        while (this.path.count() !== 0) this.path.leave();
        this.restore(new Marks(0, 0, new Found(0, 0), 0, 0));
    }

    headers(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        const count = tasks.taskCount();
        if (!this.further(bindings, tasks, 0, reports)) return false;
        for (let i: uint32 = 0; i < tasks.argumentCount(); i += 1) {
            const need = tasks.argument(i);
            const consumer = tasks.consumer(need.site);
            if (consumer !== null) this.active.insert(consumer, typing, 0);
            if (!this.run(bindings, tasks, need, reports)) return false;
            if (consumer !== null) this.active.pop();
        }
        return count === 0 || tasks.validate(bindings, reports);
    }

    // The headers from this task on, all or those of a group of texts of `code`.
    further(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, first: uint32, reports: mut<Reports>): boolean {
        this.joining = true;
        for (let i = first; i < tasks.taskCount(); i += 1) {
            const key = new Id<HeaderTask>(i);
            const state = tasks.state(key);
            if (is<Finished>(state)) continue;
            if (is<Failed>(state) || !this.run(bindings, tasks, new NeedHeader(state.site(), key), reports)) return false;
        }
        return true;
    }

    // The type of every initializer and every result. After a finding only what is still intact gets one.
    types(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, intact: Intact | null, reports: mut<Reports>): boolean {
        this.abandon(tasks);
        this.joining = false;
        for (let i: uint32 = 0; i < this.inputs.count(); i += 1) {
            const id = this.inputs.at(i);
            if (intact !== null && !intact.whole(id)) this.inputs.fail(id);
        }
        for (let i: uint32 = 0; i < this.inputs.count(); i += 1) {
            const id = this.inputs.at(i);
            if (this.inputs.refused(id) || this.inputs.has(id) || !this.inputs.asked(id)) continue;
            if (this.run(bindings, tasks, new NeedType(null, bindings.whole(id)), reports)) continue;
            if (reports.stopped()) return false;
            this.abandon(tasks);
        }
        return this.results(bindings, tasks, intact, reports);
    }

    // Also of the functions that nobody calls. The files for all targets that are not in force are left out.
    private results(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, intact: Intact | null, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (!tasks.waitsForResult(id) || bindings.syntax().outlined(bindings.definition(id))) continue;
            if (intact !== null && !intact.whole(id)) tasks.refuseResult(id);
            else if (!this.run(bindings, tasks, new NeedResult(null, id, false), reports)) {
                if (reports.stopped()) return false;
                this.abandon(tasks);
            }
        }
        return true;
    }

    // The code that the initializers can run.
    initializers(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.inputs.count(); i += 1) {
            const id = this.inputs.at(i);
            if (this.inputs.refused(id) || !this.inputs.asked(id)) continue;
            if (!this.run(bindings, tasks, new Reach(null, bindings.whole(id)), reports)) return false;
        }
        return true;
    }

    // The functions that were followed since the last failure.
    followedHelpers(): IdList<Declaration> {
        let result = new IdList<Declaration>();
        for (let i: uint32 = 0; i < this.helpers.count(); i += 1) result.append(this.helpers.at(i));
        return move(result);
    }

    select(this: mut<Order>, bindings: Bindings, headers: Headers): void { this.bodies.select(bindings, headers); }

    // The functions that are checked before the constants of the project run.
    functions(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        let roots = this.bodies.selected();
        const headers = tasks.view();
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (written(bindings, headers, id) && generic(bindings, headers, id)) roots.append(id);
        }
        return this.follow(bindings, tasks, roots, reports);
    }

    // Checks these functions, with everything that they need before.
    follow(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, roots: IdList<Declaration>, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < roots.count(); i += 1) {
            if (!this.run(bindings, tasks, new Helper(null, roots.at(i)), reports)) return false;
        }
        return true;
    }
}
