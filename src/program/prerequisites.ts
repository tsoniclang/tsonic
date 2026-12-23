import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { bodyOf } from "../names/locals.js";
import { chargeDependency } from "../diagnostics/dimensions.js";
import { follow, Helper, Path, siteOf, type Step } from "./dependencies.js";
import { request, type Source } from "./translation.js";
import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { ConstantValue, Family } from "../names/symbol.js";
import { is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { HeaderTasks } from "../signatures/headers.js";
import { ConstantAnswer, Failed, Finished, type HeaderId, type HeaderTask, NeedConstant, NeedHeader,
    PrerequisiteAnswer } from "../signatures/inputs.js";
import { Call } from "../syntax/expression.js";
import { ModuleConstant } from "../syntax/declaration.js";
import { valueNameRole } from "../syntax/leaves.js";
import type { Node, NodeId } from "../syntax/node.js";
import { Identifier } from "../syntax/production.js";
import type { Bodies } from "./bodies.js";
import { Early } from "./fragments.js";
import type { Evaluations } from "./outcomes.js";

// A parent re-reads its cursor after its prerequisite has finished. Only signatures can advance it.
class Order {
    private work: List<Step>;
    private active: PairIndex;
    private path: Path;
    private consumer: uint32 | null;
    private parents: List<NeedConstant>;
    private sources: List<Source>;
    private helpers: PairIndex;
    private prepared: PairIndex;
    private evaluations: mut<Evaluations, evaluations>;
    private bodies: mut<Bodies, bodies>;

    constructor(evaluations: mut<Evaluations>, bodies: mut<Bodies>) {
        this.bodies = bodies;
        this.work = createList<Step>();
        this.active = new PairIndex();
        this.helpers = new PairIndex();
        this.prepared = new PairIndex();
        this.parents = createList<NeedConstant>();
        this.sources = createList<Source>();
        this.path = new Path();
        this.consumer = null;
        this.evaluations = evaluations;
    }

    private dependency(this: mut<Order>, tasks: HeaderTasks, id: DeclarationId, site: NodeId): void {
        const key = tasks.dependency(id);
        if (key !== null) appendRow<Step>(this.work, new NeedHeader(site, key));
    }

    // Prepare the signature of every candidate before an ordinary selection sees the family.
    private prepare(this: mut<Order>, bindings: Bindings, tasks: HeaderTasks, id: DeclarationId, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const node = bindings.definition(id);
        const data = syntax.production(node);
        const body = is<ModuleConstant>(data) ? data.value.of(node) : bodyOf(syntax, node);
        if (body === null) return true;
        const first = body.position;
        const end = bindings.extent(id);
        if (!reports.admitWork(chargeDependency, end - first, syntax.span(node))) return false;
        for (let i = end; i > first; i -= 1) {
            const site = new Id<Node>(i - 1);
            const part = syntax.production(site);
            if (!is<Identifier>(part)) continue;
            if (!part.role.same(valueNameRole)) {
                const need = tasks.input(site);
                if (need !== null) appendRow<Step>(this.work, need);
                continue;
            }
            const value = bindings.value(site);
            if (is<ConstantValue>(value)) appendRow<Step>(this.work, new NeedConstant(site, value.owner));
            if (is<Family>(value)) {
                const parent = new Id<Node>(site.position - 1);
                const operation = syntax.production(parent);
                const call = is<Call>(operation) && operation.callee.of(parent).same(site) ? parent : site;
                for (let j = value.count(); j > 0; j -= 1) this.dependency(tasks, bindings.overload(value, j - 1), call);
            }
        }
        this.dependency(tasks, id, node);
        return true;
    }

    private helper(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, call: Helper,
        entering: boolean, reports: mut<Reports>): boolean {
        const id = call.id;
        if (entering) {
            if (this.helpers.insert(id.position, 0, 0) === null) return this.prepare(bindings, tasks, id, reports);
        } else if (this.prepared.insert(id.position, 0, 0) === null) {
            const parent = rowAt(this.parents, rowCount(this.parents) - 1);
            let headers = tasks.available(parent);
            if (!this.bodies.prepare(bindings, headers, id, reports)) return false;
            return follow(this.bodies.source(id).rows(), this.work, bindings.syntax(), reports);
        }
        popRow(this.work);
        return true;
    }

    private constant(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, need: NeedConstant,
        entering: boolean, reports: mut<Reports>): boolean {
        const id = need.constant;
        if (tasks.term(id) !== null) {
            popRow(this.work);
            return true;
        }
        if (entering) {
            if (this.consumer !== null && id.position === this.consumer) return this.path.cycle(bindings, id, 0, reports);
            const running = this.active.insert(id.position, 0, this.path.count());
            if (running !== null) return this.path.cycle(bindings, id, running, reports);
            return this.prepare(bindings, tasks, id, reports);
        }
        if (!tasks.membersReady(bindings, reports) || reports.hasErrors()) return false;
        let headers = tasks.available(need);
        if (this.prepared.insert(id.position, 0, 0) === null) {
            const source = request(bindings, headers, id, reports);
            if (source === null || !follow(source.rows(), this.work, bindings.syntax(), reports)) return false;
            appendRow(this.parents, need);
            appendRow(this.sources, move(source));
            return true;
        }
        const early = new Early(bindings, id);
        popRow(this.parents);
        const answer = early.evaluate(headers, this.bodies, popRow(this.sources), this.evaluations, reports);
        if (answer === null) return false;
        tasks.answer(bindings.syntax(), id, answer.type, answer.term);
        this.active.pop();
        popRow(this.work);
        return true;
    }

    private header(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, id: HeaderId,
        reports: mut<Reports>): boolean {
        const state = tasks.state(id);
        if (is<Failed>(state)) return false;
        if (is<Finished>(state)) {
            popRow(this.work);
            return true;
        }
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

    finish(this: mut<Order>, bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        const count = tasks.taskCount();
        for (let i: uint32 = 0; i < count + tasks.argumentCount(); i += 1) {
            if (i < count) {
                const key = new Id<HeaderTask>(i);
                const state = tasks.state(key);
                if (is<Finished>(state)) continue;
                if (is<Failed>(state)) return false;
                appendRow<Step>(this.work, new NeedHeader(state.site(), key));
            } else {
                const need = tasks.argument(i - count);
                this.consumer = tasks.consumer(need.site);
                appendRow<Step>(this.work, need);
            }
            while (rowCount(this.work) !== 0) {
                const depth = rowCount(this.work);
                const next: Step = rowAt(this.work, depth - 1);
                const site = siteOf(next);
                if (!reports.admitWork(chargeDependency, 1, bindings.syntax().span(site))) return false;
                const entering = this.path.enter(depth, site);
                if (is<NeedHeader>(next)) {
                    if (!this.header(bindings, tasks, next.header, reports)) return false;
                } else if (is<Helper>(next)) {
                    if (!this.helper(bindings, tasks, next, entering, reports)) return false;
                } else if (!this.constant(bindings, tasks, next, entering, reports)) return false;
                if (rowCount(this.work) < depth) this.path.leave();
            }
        }
        return count === 0 || tasks.validate(bindings, reports);
    }
}

export function prerequisites(bindings: Bindings, tasks: mut<HeaderTasks>, bodies: mut<Bodies>, evaluations: mut<Evaluations>,
    reports: mut<Reports>): boolean {
    if (tasks.taskCount() === 0 && tasks.argumentCount() === 0) return true;
    let order = new Order(evaluations, bodies);
    return order.finish(bindings, tasks, reports);
}
