import { type PrimitiveWitness, StringJoin } from "../../../types/domains/operators.js";
import type { BodyList } from "../../rows/body-list.js";
import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import type { Body, TemplateTypes } from "../../../core/bodies/body.js";
import type { Types } from "../../../types/formation/formation.js";
import { kindAbsence, kindTask } from "../../../types/domains/domains.js";
import { Call, Coalesce, Start, TypeTest, Scalar, Interpolate } from "../../../core/bodies/expressions.js";
import { ExpressionRef, Point, StatementRef, type Occurrence } from "../../../core/bodies/structure.js";
import {
    type BodyId,
    type ExternalId,
    type InstanceId,
    type InstanceKey,
    type ExternalKey,
    ClosureKey,
} from "../../../core/storage/key.js";
import type { TypeRow } from "../../../types/rows/type-rows.js";
import { Error, type borrow, is, move, type uint32 } from "../../../platform/core.js";
import { type List, rowAt, rowCount } from "../../../platform/list.js";
import type { Program } from "../../rows/program.js";
import { type PublishedExpression, type Target, Host, type Invocation, type SelectedBody } from "../control/bodies.js";
import { SiteCheck, type Event, type Use } from "../control/events.js";
import type { Written } from "../publication/written.js";
import type { Selection } from "../publication/select.js";
import { TestAnswer } from "./answers.js";
import type { Site } from "./need.js";
import type { Needs } from "./sites.js";

function events(body: SelectedBody, point: Occurrence): borrow<List<Event>, body> {
    if (is<ExpressionRef>(point)) {
        return body.expression(point).events;
    }
    return body.statement(point).events;
}

// The caller establishes the declaration and path. Specializing an application
// can rebuild its template, with a different body stamp at the same path.
function corresponds(left: Point, right: Point): boolean {
    const a = left.node;
    const b = right.node;
    if (left.phase !== right.phase) {
        return false;
    }
    if (is<ExpressionRef>(a)) {
        return is<ExpressionRef>(b) && a.position === b.position;
    }
    return is<StatementRef>(b) && a.position === b.position;
}

export class Uses {
    private readonly program: borrow<Program, program>;
    private readonly selected: borrow<Selection, selected>;
    private readonly needs: borrow<Needs, needs>;

    constructor(program: Program, selected: Selection, needs: Needs) {
        this.program = program;
        this.selected = selected;
        this.needs = needs;
    }

    path(application: InstanceId, path: uint32): BodyId | null {
        if (path === 0) {
            return application;
        }
        const index = this.program.rows.proofOf.lookup(application.position, path);
        if (index === null) {
            return null;
        }
        const result = new Id<ClosureKey>(index);
        const arrow = this.program.closure(result);
        if (!arrow.owner.same(application)) {
            throw new Error("Arrow belongs to another application");
        }
        return result;
    }

    private number(application: BodyId): uint32 {
        const list: borrow<BodyList> = this.selected.facts.bodies;
        return is<Id<InstanceKey>>(application) ? list.instance(application) : list.closure(application);
    }

    private member(application: BodyId, site: Site): borrow<TemplateTypes, this> {
        const index = this.number(application);
        const open: borrow<TemplateTypes | null> = this.selected.facts.bodies.code(this.program, index).body.rows
            .template;
        if (open === null || site.path !== open.path) {
            throw new Error("Site does not belong to the selected path");
        }
        return open;
    }

    private source(application: BodyId, at: Point): Point {
        const form = this.needs.written.form(application);
        const written: borrow<Body> = this.selected.facts.bodies.written(this.program, form).body;
        const source = written.sourcePhase(at);
        if (source.conversion) {
            throw new Error("An inserted conversion has no declared operation");
        }
        return source.point;
    }

    private local(application: BodyId, site: Site): Occurrence | null {
        const point = site.at;
        if (!is<Point>(point)) {
            throw new Error("Expected a point of a written operation");
        }
        const member = this.member(application, site);
        const position = this.needs.written.here(application, point.node);
        if (position !== null) {
            return position;
        }
        const source = this.source(application, point);
        const node = source.node;
        const absent = is<ExpressionRef>(node)
            ? member.localExpression(node.position) === null
            : member.localStatement(node.position) === null;
        if (!absent) {
            throw new Error("Missing occurrence of a retained operation");
        }
        const forwarded = member.forwarded(source);
        if (forwarded !== null) {
            const body = this.selected.body(this.number(application), new Host());
            return is<ExpressionRef>(node) ? body.expressionRef(forwarded) : new StatementRef(body.owner, forwarded);
        }
        const omitted = member.omittedPhases();
        for (let i: uint32 = 0; i < rowCount(omitted); i += 1) {
            if (corresponds(rowAt(omitted, i), source)) {
                return null;
            }
        }
        if (rowCount(member.choices) === 0) {
            throw new Error("Missing operation without a checked exclusion");
        }
        return null;
    }

    whole(application: BodyId, site: Site): TestAnswer | null {
        const answer = this.test(application, site);
        if (answer === null) {
            return null;
        }
        const at = site.at;
        if (!is<Point>(at)) {
            throw new Error("Missing point of a type question");
        }
        const source = this.source(application, at);
        const tests = this.member(application, site).wholeTests();
        for (let i: uint32 = 0; i < rowCount(tests); i += 1) {
            const item = rowAt(tests, i);
            if (!corresponds(source, item.point)) {
                continue;
            }
            let yes = new IdList<TypeRow>();
            const matched = item.matched;
            if (matched !== null) {
                for (let j: uint32 = 0; j < this.program.types.memberCount(matched); j += 1) {
                    yes.append(this.program.types.member(matched, j));
                }
            } else if (item.constant === null) {
                throw new Error("Missing matched members of an open test");
            }
            return new TestAnswer(item.constant, move(yes));
        }
        if (is<IdList<TypeRow>>(answer)) {
            return new TestAnswer(null, move(answer));
        }
        return new TestAnswer(answer, new IdList<TypeRow>());
    }

    test(application: BodyId, site: Site): boolean | IdList<TypeRow> | null {
        const point = site.at;
        if (!is<Point>(point) || !is<ExpressionRef>(point.node)) {
            throw new Error("No type question at this site");
        }
        const written: borrow<Written> = this.needs.written;
        const form: borrow<SelectedBody> = written.body(this.selected, written.form(application));
        const expression: borrow<PublishedExpression> = form.expression(point.node).kind;
        if (is<Start<Use>>(expression) && expression.background) {
            const input = written.here(application, expression.task.expression);
            const local = this.local(application, site);
            if (input === null && local === null) {
                return null;
            }
            if (!is<ExpressionRef>(input)) {
                throw new Error("A disposal lost its result");
            }
            const closed = this.selected.body(this.number(application), new Host());
            const task = this.program.types.kind(closed.expression(input).type).same(kindTask);
            if (task !== (local !== null)) {
                throw new Error("A disposal does not match the selected result");
            }
            return task;
        }
        const source = this.source(application, point);
        const member = this.member(application, site);
        for (let i: uint32 = 0; i < rowCount(member.choices); i += 1) {
            const branch = rowAt(member.choices, i);
            if (branch.subject !== null && corresponds(source, branch.point)) {
                return branch.yes;
            }
        }
        const local = this.local(application, site);
        if (local === null) {
            return null;
        }
        if (!is<ExpressionRef>(local)) {
            throw new Error("Type test mapped to a statement");
        }
        const closed = this.selected.body(this.number(application), new Host());
        const kind: borrow<PublishedExpression> = closed.expression(local).kind;
        if (is<Coalesce<Use>>(expression) && is<Coalesce<Use>>(kind)) {
            const left = closed.expression(kind.left.expression).type;
            const types: borrow<Types> = this.program.types;
            for (let i: uint32 = 0; i < types.memberCount(left); i += 1) {
                const arm = types.member(left, i);
                if (types.kind(arm).same(kindAbsence)) {
                    if (left.same(arm)) {
                        return true;
                    }
                    let yes = new IdList<TypeRow>();
                    yes.append(arm);
                    return move(yes);
                }
            }
            return false;
        }
        if (!is<TypeTest<Use>>(kind)) {
            throw new Error("Type test has neither an answer nor selected arms");
        }
        let result = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < rowCount(kind.types); i += 1) {
            result.append(rowAt(kind.types, i));
        }
        return move(result);
    }

    excluded(application: BodyId, site: Site): boolean {
        return this.event(application, site) === null;
    }

    target(application: BodyId, site: Site): InstanceId | ExternalId | PrimitiveWitness | null {
        const local = this.local(application, site);
        if (local === null || !is<ExpressionRef>(local)) {
            return null;
        }
        const member = this.selected.body(this.number(application), new Host());
        const expression = member.expression(local);
        const operation: borrow<PublishedExpression> = expression.kind;
        if (!expression.reachable) {
            return null;
        }
        if (is<Scalar<Use>>(operation) && operation.right !== null) {
            return operation.operation;
        }
        if (is<Interpolate<Use>>(operation) && rowCount(operation.parts) === 2) {
            return new StringJoin();
        }
        if (!is<Call<Use, Invocation>>(operation)) {
            return null;
        }
        const target: borrow<Target> = operation.target.target;
        if (is<Id<InstanceKey>>(target) || is<Id<ExternalKey>>(target)) {
            return target;
        }
        return null;
    }

    event(application: BodyId, site: Site): Point | null {
        const point = site.at;
        if (!is<Point>(point)) {
            throw new Error("No check at a non-operation site");
        }
        const local = this.local(application, site);
        if (local === null) {
            return null;
        }
        const index = this.number(application);
        const member = this.selected.body(index, new Host());
        const code: borrow<Body> = this.selected.facts.bodies.code(this.program, index).body;
        const source = this.source(application, point);
        const steps = events(member, local);
        for (let i: uint32 = 0; i < rowCount(steps); i += 1) {
            const step = rowAt(steps, i);
            const node = step.point.node;
            const owner = code.structure().owner;
            const at: Occurrence = is<ExpressionRef>(node)
                ? new ExpressionRef(owner, node.position)
                : new StatementRef(owner, node.position);
            const original = code.sourcePhase(new Point(at, step.point.phase));
            if (!original.conversion && corresponds(original.point, source)) {
                return step.point;
            }
        }
        const omitted = this.member(application, site).omittedPhases();
        for (let i: uint32 = 0; i < rowCount(omitted); i += 1) {
            if (corresponds(rowAt(omitted, i), source)) {
                return null;
            }
        }
        throw new Error("Retained occurrence has no matching phase");
    }

    check(application: BodyId, site: Site): SiteCheck | null {
        const at = this.event(application, site);
        if (at === null) {
            return null;
        }
        const body = this.selected.body(this.number(application), new Host());
        const steps = events(body, at.node);
        for (let i: uint32 = 0; i < rowCount(steps); i += 1) {
            const step = rowAt(steps, i);
            if (step.point.phase === at.phase) {
                return step.reachable ? SiteCheck.fromEvent(step) : null;
            }
        }
        throw new Error("Missing mapped event");
    }
}
