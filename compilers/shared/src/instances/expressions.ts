import type { Field } from "../core/bodies/expressions.js";
import type { borrow } from "../platform/core.js";
import { Id } from "../base/identity/id.js";
import type { BodyRows } from "../core/bodies/body.js";
import {
    CallPoints,
    AppendRange,
    ArmInstalls,
    ArmValue,
    Call,
    Cast,
    Coalesce,
    Compare,
    Conditional,
    Construct,
    type ConstructionPart,
    Element,
    type ExpressionKind,
    FieldGroup,
    Fill,
    FunctionValue,
    Initializer,
    Interpolate,
    Literal,
    Member,
    Negate,
    Prefix,
    Projection,
    Read,
    Scalar,
    SharedField,
    ShortCircuit,
    ThroughLoan,
    TypeTest,
    Start,
    Wait,
} from "../core/bodies/expressions.js";
import { Child, ExpressionRow, OpenScalar, OpenQuotation, type Pause } from "../core/bodies/links.js";
import { BindingRef, ExpressionRef } from "../core/bodies/structure.js";
import { Join } from "../core/operations/build.js";
import { Call as Invocation, type Target } from "../core/operations/call.js";
import { Arithmetic, Compare as Comparison, Convert, Test, Unary } from "../core/operations/compute.js";
import { Copy, Write } from "../core/operations/transfer.js";
import type { Constant } from "../core/storage/constant.js";
import { ClosureKey, ModuleConstantKey } from "../core/storage/key.js";
import { Error, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { kindUnion } from "../types/domains/domains.js";
import { NumericConversion, NumericOperation } from "../types/domains/operators.js";
import type { TypeId } from "../types/rows/type-rows.js";
import { type Occurrences, Specialization } from "./occurrences.js";
import { Renumbering } from "./retention/renumber.js";

function translated(ids: Occurrences, type: TypeId): TypeId {
    const change: borrow<Specialization | Renumbering> = ids.change;
    return is<Specialization>(change) ? change.map.type(type) : type;
}

function uses(ids: Occurrences, source: List<Child>): List<Child> {
    let result = createList<Child>();
    for (let i: uint32 = 0; i < rowCount(source); i += 1) {
        appendRow(result, ids.child(rowAt(source, i)));
    }
    return move(result);
}

function optional(ids: Occurrences, use: Child | null): Child | null {
    return use === null ? null : ids.child(use);
}

function projection(ids: Occurrences, value: Projection<Child>): Projection<Child> {
    const base = ids.child(value.base);
    const acquire = value.acquire === null ? null : ids.point(value.acquire);
    const part: borrow<Field | SharedField | ArmValue | Element<Child> | ThroughLoan> = value.part;
    if (is<Element<Child>>(part)) {
        return new Projection<Child>(
            base,
            new Element<Child>(ids.child(part.selector), ids.point(part.bounds)),
            acquire,
        );
    }
    if (is<ArmValue>(part)) {
        return new Projection<Child>(base, new ArmValue(translated(ids, part.type)), acquire);
    }
    if (is<SharedField>(part)) {
        let members = createList<Member>();
        for (let i: uint32 = 0; i < rowCount(part.members); i += 1) {
            const member: Member = rowAt(part.members, i);
            appendRow(members, new Member(translated(ids, member.type), member.field));
        }
        const field = new SharedField(part.name, translated(ids, part.type), move(members));
        const change: borrow<Specialization | Renumbering> = ids.change;
        if (is<Specialization>(change)) {
            const parent = rowAt(ids.source.expressions, value.base.expression.position).type;
            return new Projection<Child>(base, change.fields.field(field, change.map.type(parent)), acquire);
        }
        return new Projection<Child>(base, move(field), acquire);
    }
    return new Projection<Child>(base, part, acquire);
}

function test(ids: Occurrences, rows: BodyRows, id: ExpressionRef, value: TypeTest<Child>): TypeTest<Child> {
    const number = ids.computation(id);
    let types = createList<TypeId>();
    if (number !== null) {
        const op = rows.operations.at(number).operation;
        if (!is<Test>(op)) {
            throw new Error("A typed test did not close to its selected alternatives");
        }
        for (let i: uint32 = 0; i < op.arms.count; i += 1) {
            appendRow(types, rows.pool.at(op.arms, i));
        }
    } else {
        for (let i: uint32 = 0; i < rowCount(value.types); i += 1) {
            appendRow(types, translated(ids, rowAt(value.types, i)));
        }
    }
    return new TypeTest<Child>(ids.child(value.value), move(types));
}

function operands(ids: Occurrences, value: Call<Child, Target>, result: mut<List<Child>>): void {
    if (value.receiver !== null) {
        appendRow(result, ids.child(value.receiver));
    }
    for (let i: uint32 = 0; i < rowCount(value.inputs); i += 1) {
        appendRow(result, ids.child(rowAt(value.inputs, i)));
    }
}

function invocation(
    ids: Occurrences,
    rows: BodyRows,
    value: Call<Child, Target>,
): ExpressionKind<Child, Target, Pause> {
    const op = rows.operations.at(ids.operation(value.invoke, 0)).operation;
    if (is<Invocation>(op)) {
        return new Call<Child, Target>(
            op.target,
            optional(ids, value.callee),
            optional(ids, value.receiver),
            uses(ids, value.inputs),
            new CallPoints(
                ids.point(value.handoff),
                ids.point(value.invoke),
                value.bounds === null ? null : ids.point(value.bounds),
            ),
        );
    }
    if (is<Write>(op)) {
        const input = op.value;
        if (is<Id<Constant>>(input)) {
            return new Literal(input, ids.point(value.invoke));
        }
    }
    if (is<Copy>(op)) {
        const root = rows.places.at(op.place).root;
        if (is<Id<ModuleConstantKey>>(root)) {
            return new Read(root, null);
        }
    }
    let inputs = createList<Child>();
    operands(ids, value, inputs);
    if (is<Copy>(op) && rowCount(inputs) === 1) {
        return new Projection<Child>(rowAt(inputs, 0), new ThroughLoan(), null);
    }
    if (is<Arithmetic>(op) && rowCount(inputs) === 2) {
        const numeric = new NumericOperation(op.operator, op.domain, op.policy);
        return new Scalar<Child>(rowAt(inputs, 0), numeric, rowAt(inputs, 1), ids.point(value.invoke));
    }
    if (is<Join>(op)) {
        return new Interpolate<Child>(move(inputs));
    }
    throw new Error("Unaccounted replacement for a typed invocation");
}

function calculation(
    ids: Occurrences,
    rows: BodyRows,
    id: ExpressionRef,
    value: OpenScalar,
): ExpressionKind<Child, Target, Pause> | OpenScalar {
    const left = ids.child(value.left);
    const right = optional(ids, value.right);
    if (is<Renumbering>(ids.change)) {
        return new OpenScalar(value.operation, left, right);
    }
    const number = ids.computation(id);
    if (number === null) {
        throw new Error("Unlinked open calculation");
    }
    const op = rows.operations.at(number).operation;
    if (is<Unary>(op)) {
        return new Scalar<Child>(left, new NumericOperation(op.operator, op.domain, op.policy), right, left.take);
    }
    if (is<Arithmetic>(op) && right !== null) {
        return new Scalar<Child>(left, new NumericOperation(op.operator, op.domain, op.policy), right, right.take);
    }
    if (is<Comparison>(op) && right !== null) {
        return new Compare<Child>(left, op.relation, op.subject, right);
    }
    if (is<Convert>(op)) {
        return new Cast<Child>(left, new NumericConversion(op.from, op.to, op.policy), null);
    }
    throw new Error("Unresolved numeric expression");
}

function installed(ids: Occurrences, value: Initializer<Child>): Initializer<Child> {
    return new Initializer<Child>(value.position, ids.child(value.value), ids.point(value.install));
}

function construction(ids: Occurrences, value: Construct<Child>): Construct<Child> {
    let parts = createList<ConstructionPart<Child>>();
    for (let i: uint32 = 0; i < rowCount(value.parts); i += 1) {
        const part = rowAt(value.parts, i);
        if (is<Initializer<Child>>(part)) {
            appendRow<ConstructionPart<Child>>(parts, installed(ids, part));
        } else if (is<AppendRange<Child>>(part)) {
            appendRow<ConstructionPart<Child>>(
                parts,
                new AppendRange<Child>(ids.child(part.source), part.remaining, ids.point(part.install), part.whole),
            );
        } else {
            let fields = createList<Initializer<Child>>();
            for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
                appendRow(fields, installed(ids, rowAt(part.fields, j)));
            }
            let unpacked = createList<BindingRef>();
            for (let j: uint32 = 0; j < rowCount(part.parts); j += 1) {
                appendRow(unpacked, ids.binding(rowAt(part.parts, j)));
            }
            appendRow<ConstructionPart<Child>>(
                parts,
                new FieldGroup<Child>(ids.child(part.source), ids.binding(part.binding), move(fields), move(unpacked)),
            );
        }
    }
    return new Construct<Child>(ids.binding(value.receiver), move(parts), ids.point(value.complete));
}

function installations(ids: Occurrences, pair: ArmInstalls): ArmInstalls {
    return new ArmInstalls(
        pair.yes === null ? null : ids.labelPoint(pair.yes),
        pair.no === null ? null : ids.labelPoint(pair.no),
    );
}

function alternative(
    ids: Occurrences,
    type: TypeId,
    value: Conditional<Child> | Coalesce<Child> | ShortCircuit<Child>,
): ExpressionKind<Child, Target, Pause> {
    const change: borrow<Specialization | Renumbering> = ids.change;
    const predicate = is<Conditional<Child>>(value)
        ? value.test
        : is<ShortCircuit<Child>>(value)
          ? value.left
          : value.left;
    const edge = predicate.decision;
    const answer = edge !== null && is<Renumbering>(change) ? change.retained().choice(edge) : null;
    if (answer !== null) {
        if (is<Coalesce<Child>>(value) && answer) {
            const acquire = value.acquire === null ? null : ids.point(value.acquire);
            return new Projection<Child>(ids.child(value.left), new ArmValue(type), acquire);
        }
        // Decisions without remaining work already forward to the chosen child.
        const result = is<Conditional<Child>>(value)
            ? answer
                ? value.yes
                : value.no
            : is<ShortCircuit<Child>>(value)
              ? value.right
              : value.fallback;
        let effects = createList<Child>();
        appendRow(effects, ids.child(predicate));
        return new Prefix<Child>(move(effects), ids.child(result));
    }
    if (is<Conditional<Child>>(value)) {
        return new Conditional<Child>(
            ids.child(value.test),
            ids.child(value.yes),
            ids.child(value.no),
            installations(ids, value.installs),
        );
    }
    if (is<ShortCircuit<Child>>(value)) {
        return new ShortCircuit<Child>(
            ids.child(value.left),
            value.decisive,
            ids.child(value.right),
            installations(ids, value.installs),
        );
    }
    return new Coalesce<Child>(
        ids.child(value.left),
        ids.child(value.fallback),
        value.acquire === null ? null : ids.point(value.acquire),
        installations(ids, value.installs),
    );
}

function expression(
    ids: Occurrences,
    rows: BodyRows,
    id: ExpressionRef,
): ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation {
    const op: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
        ids.source.expressions,
        id.position,
    ).kind;
    const change: borrow<Specialization | Renumbering> = ids.change;
    if (is<Literal>(op)) {
        return new Literal(
            is<Specialization>(change) ? change.map.constant(op.constant) : op.constant,
            op.install === null ? null : ids.labelPoint(op.install),
        );
    }
    if (is<Read>(op)) {
        const root = op.root;
        return new Read(
            is<BindingRef>(root) ? ids.binding(root) : root,
            op.acquire === null ? null : ids.point(op.acquire),
        );
    }
    if (is<Projection<Child>>(op)) {
        const part: borrow<Field | SharedField | ArmValue | Element<Child> | ThroughLoan> = op.part;
        if (is<ArmValue>(part) && is<Specialization>(change)) {
            const type = change.map.type(part.type);
            const parent = change.map.type(rowAt(ids.source.expressions, op.base.expression.position).type);
            if (type.same(parent) || change.fields.types.kind(type).same(kindUnion)) {
                const base = op.base;
                const acquire = op.acquire;
                const use =
                    acquire === null
                        ? base
                        : new Child(base.expression, base.mode, acquire, base.decision, base.convert);
                return new Cast<Child>(ids.child(use), null, null);
            }
        }
        return projection(ids, op);
    }
    if (is<TypeTest<Child>>(op)) {
        return test(ids, rows, id, op);
    }
    if (is<Cast<Child>>(op)) {
        const delivery = op.delivery;
        return new Cast<Child>(
            ids.child(op.value),
            op.numeric,
            is<Specialization>(change) && delivery !== null ? change.map.delivery(delivery) : delivery,
        );
    }
    if (is<OpenQuotation>(op)) {
        return new OpenQuotation(is<Specialization>(change) ? change.map.quotation(op.quotation) : op.quotation);
    }
    if (is<OpenScalar>(op)) {
        return calculation(ids, rows, id, op);
    }
    if (is<Scalar<Child>>(op)) {
        return new Scalar<Child>(ids.child(op.left), op.operation, optional(ids, op.right), ids.point(op.compute));
    }
    if (is<Negate<Child>>(op)) {
        return new Negate<Child>(ids.child(op.value));
    }
    if (is<Compare<Child>>(op)) {
        return new Compare<Child>(ids.child(op.left), op.relation, op.subject, ids.child(op.right));
    }
    if (is<Prefix<Child>>(op)) {
        return new Prefix<Child>(uses(ids, op.effects), ids.child(op.result));
    }
    if (is<Conditional<Child> | Coalesce<Child> | ShortCircuit<Child>>(op)) {
        return alternative(ids, rowAt(ids.source.expressions, id.position).type, op);
    }
    if (is<Construct<Child>>(op)) {
        return construction(ids, op);
    }
    if (is<Fill>(op)) {
        return new Fill();
    }
    if (is<Interpolate<Child>>(op)) {
        return new Interpolate<Child>(uses(ids, op.parts));
    }
    if (is<FunctionValue<Child>>(op)) {
        const key = op.functionId;
        const captures = uses(ids, op.captures);
        if (!is<Specialization>(change)) {
            return new FunctionValue<Child>(key, move(captures), ids.point(op.complete));
        }
        if (is<Id<ClosureKey>>(key)) {
            return new FunctionValue<Child>(change.map.closure(key), move(captures), ids.point(op.complete));
        }
        return new FunctionValue<Child>(change.map.declared(key), move(captures), ids.point(op.complete));
    }
    if (is<Call<Child, Target>>(op)) {
        return invocation(ids, rows, op);
    }
    if (is<Start<Child>>(op)) {
        return new Start<Child>(ids.child(op.task), op.background);
    }
    return new Wait<Child, Pause>(ids.child(op.task), ids.pause(op.waiting));
}

export function expressions(ids: Occurrences, rows: BodyRows): List<ExpressionRow> {
    const change: borrow<Specialization | Renumbering> = ids.change;
    let result = createList<ExpressionRow>();
    for (let i: uint32 = 0; i < rowCount(ids.source.expressions); i += 1) {
        const id = new ExpressionRef(ids.source.owner, i);
        if (is<Renumbering>(change) && !change.retained().expression(id)) {
            continue;
        }
        const row: borrow<ExpressionRow> = rowAt(ids.source.expressions, i);
        const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
        const type =
            is<Specialization>(change) && is<Literal>(kind)
                ? change.map.literal(kind.constant, row.type)
                : translated(ids, row.type);
        appendRow(result, new ExpressionRow(ids.site(id, rows), type, expression(ids, rows, id)));
    }
    return move(result);
}
