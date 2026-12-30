import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { spelling } from "../../names/declarations/declaration.js";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowCount } from "../../platform/list.js";
import { prepareShape } from "../../signatures/relations/shapes.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindApplication, kindNever, kindUnion, kindVariable } from "../../types/domains/domains.js";
import { Assumption, Scope, subjectOf, subjectScope, subjectType } from "../../types/formation/bounds.js";
import { Impossible, Invalid, prove, Proven, Question } from "../../signatures/relations/conditions.js";
import { fieldOn } from "../../signatures/relations/shape-bounds.js";
import { noArguments, ownedPassing, Partition, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Lesson, Projection, ConditionTest, type TypedExpression } from "../rows/expressions.js";
import { FieldAt, SharedMember } from "../rows/field-rows.js";
import { rights } from "./places.js";

export class Asked implements ImplicitlyCopyable {
    readonly annotation: NodeId;
    readonly predicate: TypeId;

    constructor(annotation: NodeId, predicate: TypeId) {
        this.annotation = annotation;
        this.predicate = predicate;
    }
}

export class Partitioned implements ImplicitlyCopyable {
    readonly split: Partition;
    readonly test: ConditionTest;

    constructor(split: Partition, test: ConditionTest) {
        this.split = split;
        this.test = test;
    }
}

function joined(context: mut<Context>, members: IdList<TypeRow>, site: Span, reports: mut<Reports>): TypeId | null {
    if (members.count() === 0) {
        return context.headers.types().existingPrimitive(kindNever);
    }
    return members.count() === 1 ? members.at(0) : context.headers.editTypes().union(members, reports, site);
}

export function conditionTest(
    context: mut<Context>,
    rows: mut<TypedRows>,
    subject: ExpressionId,
    asked: Asked,
    reports: mut<Reports>,
): Partitioned | null {
    const observed = context.flow.observed(context.headers.types(), rows, subject, context.scope);
    const source = subjectType(observed);
    const scope = subjectScope(observed);
    const site = context.bindings.syntax().span(asked.annotation);
    let matched = new IdList<TypeRow>();
    let remaining = new IdList<TypeRow>();
    const count = context.headers.types().memberCount(source);
    let open = false;
    for (let position: uint32 = 0; position < count; position += 1) {
        const member = context.headers.types().member(source, position);
        const request = new Question(subjectOf(scope, member), asked.predicate, noArguments, asked.annotation);
        const mark = context.headers.claimMark();
        const result = prove(context.bindings, context.headers, request, reports);
        context.headers.rewindClaims(mark);
        if (is<Invalid>(result)) {
            return null;
        }
        if (!is<Impossible>(result)) {
            matched.append(member);
        }
        if (!is<Proven>(result)) {
            remaining.append(member);
            if (!is<Impossible>(result)) {
                open = true;
            }
        }
    }
    const yes = joined(context, matched, site, reports);
    const no = joined(context, remaining, site, reports);
    if (yes === null || no === null) {
        return null;
    }
    const first = rowCount(rows.lessons);
    const place = rows.places.stable(subject);
    if (open && place !== null) {
        let types = context.headers.editTypes();
        const local = types.bounds.enter(new Scope(context.declaration, scope));
        const fact = new Assumption(asked.predicate, asked.annotation);
        const refined = subjectOf(local, yes);
        types.bounds.assume(refined, fact);
        for (let i: uint32 = 0; i < matched.count(); i += 1) {
            const member = matched.at(i);
            if (!member.same(yes) && types.open(member)) {
                types.bounds.assume(subjectOf(local, member), fact);
            }
        }
        types.bounds.seal(local);
        appendRow(rows.lessons, new Lesson(place, types.bounds.identify(refined)));
    }
    const test = new ConditionTest(asked.predicate, first, rowCount(rows.lessons) - first);
    return new Partitioned(new Partition(yes, no), test);
}

// A read of a field, and its name in the source.
export class WrittenField implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly name: NodeId;

    constructor(node: NodeId, name: NodeId) {
        this.node = node;
        this.name = name;
    }
}

// The field that all members have which are left at this place. Null without a finding if there is none.
export function sharedField(
    context: mut<Context>,
    rows: mut<TypedRows>,
    written: WrittenField,
    base: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    const name = written.name;
    const value: TypedExpression = rows.expressions.at(base);
    const form = context.headers.types().kind(value.type);
    if (!form.same(kindUnion) && !form.same(kindVariable) && !form.same(kindApplication)) {
        return null;
    }
    const text = spelling(context.bindings.syntax(), name);
    if (!prepareShape(context.bindings, context.headers, value.type, context.bindings.syntax().span(name), reports)) {
        return null;
    }
    const number = rows.places.field(text);
    const observed = context.flow.observed(context.headers.types(), rows, base, context.scope);
    let members = createList<SharedMember>();
    let type: TypeId | null = null;
    const types = context.headers.types();
    const count = types.memberCount(value.type);
    for (let position: uint32 = 0; position < count; position += 1) {
        const member = types.member(value.type, position);
        const field = fieldOn(context.bindings, context.headers, subjectOf(subjectScope(observed), member), text);
        const own = field === null ? null : field.type;
        if (own === null || (type !== null && !type.same(own))) {
            return null;
        }
        type = own;
        appendRow(members, new SharedMember(member, field === null ? null : field.position));
    }
    if (type === null) {
        return null;
    }
    const access = rights(context, rows, value).project(name, ownedPassing, true);
    const shared = rows.share(text, members);
    return rows.expression(written.node, type, new Projection(base, new FieldAt(null, 0, number), shared, access));
}
