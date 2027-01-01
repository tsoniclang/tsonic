import { Choice } from "../../tree/expression.js";
import { AbsentLiteral } from "../../tree/literal.js";
import type { Coalesce } from "@core/bodies/expressions";
import { complete } from "../cleanup/entries.js";
import { type Projection } from "@core/bodies/expressions";
import type { ExpressionRef, StatementRef } from "@core/bodies/structure";
import { type mut, Error, type borrow, is } from "@platform/core";
import type { Use, Suspension } from "@program/targets/control/events";
import { kindNever, kindVoid, kindString } from "@types/domains/domains";
import { type PassingMode, TypeId } from "@types/rows/type-rows";
import type { Block } from "../../tree/block.js";
import { Assign, Evaluate, Variable } from "../../tree/statement.js";
import { type Frame } from "../frame/frame.js";
import { heldAs, holding } from "../frame/held.js";
import { method0, reference, take, type ExpressionId, invoke0, method1, typeValue } from "../frame/expression.js";
import type { Reading } from "../frame/source.js";
import { returned, returnedArm, returning } from "../frame/returning.js";
import { boundContent, runtime1 } from "../types/typing.js";
import { typedInput } from "../values/union.js";
import { deliveredType, readInput } from "./places.js";
import { granted, JoinedLoan, Owners } from "./origins.js";
import type { Type } from "../../tree/type.js";
import { Id } from "@base/identity/id";
import type { InstanceKey } from "@core/storage/key";
import { ArmValue, Cast, Read } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import type { ExpressionKind } from "@core/bodies/expressions";
import { Invocation } from "@program/targets/control/bodies";
import { MoveValue } from "@program/targets/control/events";
import { onlyArm, scalar } from "../../layout/union.js";
import { runtimeKeep } from "../../runtime/catalog.js";

// A choice between a place that can change and one that is only read is only read.
export function joinAccess(yes: Use, no: Use): PassingMode {
    return yes.mode.mutable() ? no.mode : yes.mode;
}

export function joinPlace(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    access: PassingMode,
    owners: Id<Type> | null,
): ExpressionId | null {
    const type = reading.body.expression(id).type;
    const kind = frame.link.program.types.kind(type);
    if (kind.same(kindVoid) || kind.same(kindNever)) {
        return null;
    }
    const from = returning(frame, id) ? frame.resultOrigin : owners;
    const body = frame.body.id;
    const declared =
        frame.link.variables !== null && is<Id<InstanceKey>>(body)
            ? frame.link.names.families.source.expression(body, id)
            : null;
    const form = boundContent(frame.link, declared, type, access, from);
    const row = reading.body.expression(id);
    const name = frame.proposed(row.names);
    if (pauses(frame, id)) {
        const keep = runtime1(frame.link, runtimeKeep, form);
        const make = typeValue(frame.link.tree, keep);
        const empty = invoke0(frame.link.tree, make);
        frame.reserveChoice(new Variable(name, keep, empty));
    } else {
        frame.statement(new Variable(name, form, null));
    }
    return reference(frame.link.tree, name);
}

// Whether a branch of this expression waits, so that the step comes back into it.
export function pauses(frame: Frame, id: ExpressionRef | StatementRef): boolean {
    return frame.link.names.records.order(frame.body).pauses(id);
}

export class Join {
    readonly target: ExpressionId | null;
    readonly kept: boolean;
    readonly expression: ExpressionRef;
    readonly access: PassingMode;
    readonly owners: Id<Type> | null;
    constructor(
        target: ExpressionId | null,
        kept: boolean,
        expression: ExpressionRef,
        access: PassingMode,
        owners: Id<Type> | null,
    ) {
        this.target = target;
        this.kept = kept;
        this.expression = expression;
        this.access = access;
        this.owners = owners;
    }
    result(frame: mut<Frame>): ExpressionId | null {
        const target = this.target;
        if (target === null || !this.kept) {
            return target;
        }
        const content = method0(frame.link.tree, target, "take");
        return frame.temporary(content, false);
    }
    give(frame: mut<Frame>, value: ExpressionId): void {
        const target = this.target;
        if (target === null) {
            throw new Error("A choice without a result");
        }
        if (this.kept) {
            const fill = method1(frame.link.tree, target, "fill", value);
            frame.statement(new Evaluate(fill, true));
        } else {
            frame.statement(new Assign(target, value));
        }
    }
}

// The arm without a value. Mojo asks for the end of the empty optional.
export function afterEmpty(frame: mut<Frame>, value: ExpressionId, body: Block): Block {
    frame.begin();
    const owner = take(frame.link.tree, value);
    const end = method0(frame.link.tree, owner, "deinit_assert_empty");
    frame.statement(new Evaluate(end, true));
    frame.include(body);
    return frame.end();
}

// The value of one arm goes into the variable of the choice, in the type and the form of the whole expression.
export function joined(reading: Reading, frame: mut<Frame>, join: Join, use: Use, value: ExpressionId): void {
    const result = reading.body.expression(join.expression).type;
    const mode = heldAs(frame.link, result, join.access);
    const source = deliveredType(reading, use);
    const loan = !join.access.owned() && !join.access.mutable();
    const operand = loan ? readInput(reading, frame, use, value) : value;
    if (returning(frame, join.expression) && result.same(reading.body.signature.result.type)) {
        const arm = returnedArm(reading, frame, use, source, operand);
        if (arm !== null) {
            join.give(frame, arm);
            return;
        }
    }
    const owners = join.owners;
    if (owners !== null && !returning(frame, join.expression)) {
        const value = granted(frame.link, new JoinedLoan(result, join.access, owners), source, operand);
        join.give(frame, value);
        return;
    }
    const given = typedInput(frame, source, result, join.access.owned(), operand);
    const selected = returning(frame, join.expression)
        ? returned(reading, frame, use, given, mode)
        : holding(frame.link, given, mode);
    join.give(frame, selected);
}

// The local without a name of the source whose only arm the value moves out.
export function movedArm(reading: Reading, use: Use): BindingRef | null {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(use.expression).kind;
    if (is<Cast<Use>>(kind)) {
        return movedArm(reading, kind.value);
    }
    if (!is<Projection<Use>>(kind) || !is<ArmValue>(kind.part) || !is<MoveValue>(use.access)) {
        return null;
    }
    const base: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(
        kind.base.expression,
    ).kind;
    return is<Read>(base) && is<BindingRef>(base.root) ? base.root : null;
}

// One way of the choice has moved the value out of an Optional with a planned release. The other way ends the empty one.
export function endOther(reading: Reading, frame: mut<Frame>, taken: BindingRef | null, other: Block): Block {
    if (taken === null) {
        return other;
    }
    const binding = reading.body.binding(taken);
    if (
        binding.declaration !== null ||
        !binding.mode.owned() ||
        frame.kept(taken) ||
        onlyArm(reading.program, binding.type) === null ||
        !frame.link.layout.releasing.requiresPlan(binding.type)
    ) {
        return other;
    }
    const place = frame.local(taken);
    return afterEmpty(frame, place, other);
}

export function choice(
    frame: mut<Frame>,
    variable: Variable,
    test: ExpressionId,
    yes: ExpressionId,
    no: ExpressionId,
): ExpressionId {
    const first = is<AbsentLiteral>(frame.link.tree.expressions.at(yes));
    const second = is<AbsentLiteral>(frame.link.tree.expressions.at(no));
    const plain = frame.link.tree.addExpression(new Choice(test, yes, no));
    if (!first && !second) {
        return plain;
    }
    const type = typeValue(frame.link.tree, variable.type);
    const empty = invoke0(frame.link.tree, type);
    const value = frame.link.tree.addExpression(new Choice(test, first ? empty : yes, second ? empty : no));
    frame.link.tree.markTyped(value, plain);
    return value;
}

export function inlineResult(reading: Reading, join: Join): boolean {
    const type = reading.body.expression(join.expression).type;
    const kind = reading.program.types.kind(type);
    return (
        !join.kept &&
        (scalar(kind) || (join.access.owned() && (kind.same(kindString) || onlyArm(reading.program, type) !== null)))
    );
}

export function simpleArm(frame: Frame, body: Block, result: ExpressionId): ExpressionId | null {
    if (body.count !== 1) {
        return null;
    }
    const row = frame.link.tree.statement(body, 0);
    return is<Assign>(row) && row.target.same(result) ? row.value : null;
}

// The owners of a loan that comes from either side of `??`.
export function coalescedOwners(
    reading: Reading,
    frame: mut<Frame>,
    node: Coalesce<Use>,
    target: TypeId,
    left: TypeId,
): Id<Type> | null {
    let suppliers = new Owners(node.fallback.mode);
    suppliers.branch(reading, frame, node.left, target, left);
    suppliers.branch(reading, frame, node.fallback, target, deliveredType(reading, node.fallback));
    return suppliers.origin(frame.link);
}

export function completePresent(reading: Reading, frame: mut<Frame>, node: Coalesce<Use>): void {
    if (node.acquire !== null) {
        complete(reading, frame, node.acquire);
    }
    if (node.installs.yes !== null) {
        complete(reading, frame, node.installs.yes);
    }
    const decision = node.left.decision;
    if (decision !== null) {
        complete(reading, frame, decision);
    }
}
