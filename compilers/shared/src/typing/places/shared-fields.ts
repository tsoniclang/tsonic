import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { spelling } from "../../names/declarations/declaration.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowCount } from "../../platform/list.js";
import { hasShape, prepareShape, shapeField } from "../../signatures/relations/shapes.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindNever, kindUnion, kindVariable } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { ownedPassing, Partition, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Lesson, Projection, ShapeTest, type TypedExpression } from "../rows/expressions.js";
import { FieldAt, SharedMember } from "../rows/field-rows.js";
import { rights } from "./places.js";

// The shape of a test, and where it is written.
export class Asked implements ImplicitlyCopyable {
    readonly annotation: NodeId;
    readonly shape: TypeId;

    constructor(annotation: NodeId, shape: TypeId) {
        this.annotation = annotation;
        this.shape = shape;
    }
}

// The test for a shape, with the two sets of members.
export class Shaped implements ImplicitlyCopyable {
    readonly split: Partition;
    readonly test: ShapeTest;

    constructor(split: Partition, test: ShapeTest) {
        this.split = split;
        this.test = test;
    }
}

// For an open member the test says that the place has the fields, so each of them becomes a fact.
function learn(rows: mut<TypedRows>, types: Types, subject: ExpressionId, shape: TypeId, open: boolean): ShapeTest {
    const first = rowCount(rows.lessons);
    const count: uint32 = open ? types.recordNames(shape).count : 0;
    for (let position: uint32 = 0; position < count; position += 1) {
        const name = rows.places.field(types.fieldName(shape, position));
        const place = rows.places.lesson(subject, name);
        if (place !== null) {
            appendRow(rows.lessons, new Lesson(place, shape));
        }
    }
    return new ShapeTest(shape, first, rowCount(rows.lessons) - first);
}

function joined(context: mut<Context>, members: IdList<TypeRow>, site: Span, reports: mut<Reports>): TypeId | null {
    if (members.count() === 0) {
        return context.headers.types().existingPrimitive(kindNever);
    }
    return members.count() === 1 ? members.at(0) : context.headers.editTypes().union(members, reports, site);
}

// The members that have the shape, and the others. One of the two can be none. A member that depends on a type parameter is in both.
export function shapeTest(
    context: mut<Context>,
    rows: mut<TypedRows>,
    subject: ExpressionId,
    asked: Asked,
    reports: mut<Reports>,
): Shaped | null {
    const source = rows.expressions.at(subject).type;
    const shape = asked.shape;
    const site = context.bindings.syntax().span(asked.annotation);
    if (!prepareShape(context.bindings, context.headers, source, site, reports)) {
        return null;
    }
    let matched = new IdList<TypeRow>();
    let remaining = new IdList<TypeRow>();
    const count = context.headers.types().memberCount(source);
    let open = false;
    for (let position: uint32 = 0; position < count; position += 1) {
        const types = context.headers.types();
        const member = types.member(source, position);
        const fits = hasShape(context.bindings, context.headers, member, shape);
        const unknown = !fits && (types.open(member) || types.open(shape));
        if (unknown) {
            open = true;
        }
        if (fits || unknown) {
            matched.append(member);
        }
        if (!fits) {
            remaining.append(member);
        }
    }
    const yes = joined(context, matched, site, reports);
    const no = joined(context, remaining, site, reports);
    if (yes === null || no === null) {
        return null;
    }
    const test = learn(rows, context.headers.types(), subject, shape, open);
    return new Shaped(new Partition(yes, no), test);
}

// Whether a member of the type has this shape.
export function hasMember(
    context: mut<Context>,
    type: TypeId,
    shape: TypeId,
    site: Span,
    reports: mut<Reports>,
): boolean {
    if (!prepareShape(context.bindings, context.headers, type, site, reports)) {
        return false;
    }
    const count = context.headers.types().memberCount(type);
    for (let position: uint32 = 0; position < count; position += 1) {
        const member = context.headers.types().member(type, position);
        if (hasShape(context.bindings, context.headers, member, shape)) {
            return true;
        }
    }
    return false;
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

// The type of the field in all shapes of a fact. Null if they do not agree.
function fieldOf(types: Types, shapes: TypeId | null, name: string): TypeId | null {
    if (shapes === null) {
        return null;
    }
    let type: TypeId | null = null;
    const count = types.memberCount(shapes);
    for (let index: uint32 = 0; index < count; index += 1) {
        const shape = types.member(shapes, index);
        const position = types.fieldPosition(shape, name);
        const own = position === null ? null : types.argument(shape, position);
        if (own === null || (type !== null && !type.same(own))) {
            return null;
        }
        type = own;
    }
    return type;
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
    if (!form.same(kindUnion) && !form.same(kindVariable)) {
        return null;
    }
    const text = spelling(context.bindings.syntax(), name);
    if (!prepareShape(context.bindings, context.headers, value.type, context.bindings.syntax().span(name), reports)) {
        return null;
    }
    const number = rows.places.field(text);
    const fact = rows.places.lesson(base, number);
    let members = createList<SharedMember>();
    let type: TypeId | null = null;
    const types = context.headers.types();
    const learned = fact === null ? null : fieldOf(types, context.flow.facts.get(fact), text);
    const count = types.memberCount(value.type);
    for (let position: uint32 = 0; position < count; position += 1) {
        const member = types.member(value.type, position);
        const field = shapeField(context.bindings, context.headers, member, text);
        const own = field !== null ? field.type : types.open(member) ? learned : null;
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
