import { loanForm } from "../../layout/loan.js";
import { intrinsicPointer, intrinsicStringSpan } from "../../tree/intrinsic.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { kindString } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { fieldChoice, insertField, takeName, viewName } from "./fields.js";
import { operatorEqual, operatorNot } from "../../tree/operator.js";
import { absence, scalar, scalarUnion, tagged, wrappedArm, onlyArm } from "../../layout/union.js";
import { Binding } from "../../tree/binding.js";
import { Choice, Receiver, Subscript, Take, Unary } from "../../tree/expression.js";
import { type AbsentLiteral, TruthLiteral, absent } from "../../tree/literal.js";
import { FunctionItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import { conventionOwn, conventionRead, Outcome, Parameter, Type, readOrigin } from "../../tree/type.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke0,
    invoke1,
    member,
    method0,
    reference,
    take,
    typeValue,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { plainType } from "../../layout/shape.js";
import { valueType, loanType, spanArm, payloadType, receiverType } from "../types/typing.js";
import { runtimeCall } from "../adapters/apply.js";
import { runtimeTakeOption } from "../../runtime/catalog.js";

export function nativeChoice(link: Link, type: TypeId): boolean {
    return tagged(link.program, type) && scalarUnion(link.program, type);
}

// §36. A native owner with a separate, typed read view. Permit only
// text and distinct local value types whose copy cannot run a release operation.
export function recordChoice(link: Link, type: TypeId): boolean {
    if (
        !fieldChoice(link, type) ||
        !link.program.implicit(type) ||
        link.layout.releasing.has(type) ||
        link.layout.reads(type) ||
        link.layout.changes(type)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const arm = link.program.types.member(type, i);
        if (absence(link.program, arm) || scalar(link.program.types.kind(arm))) {
            continue;
        }
        if (link.program.types.kind(arm).same(kindString)) {
            continue;
        }
        const layout = link.program.classLayout(arm);
        if (
            layout === null ||
            layout.form.external !== null ||
            !link.program.implicit(arm) ||
            link.layout.boxes.has(arm)
        ) {
            return false;
        }
    }
    return true;
}

export function choiceArm(link: mut<Link>, union: TypeId, arm: TypeId): Id<Type> {
    if (!wrappedArm(link.program, union, arm)) {
        return payloadType(link, union, arm);
    }
    const binding = link.struct(arm);
    return link.plain(binding);
}

// Each borrowed arm takes its origin from the matching slot in the declaration.
export function viewPosition(link: Link, union: TypeId, arm: TypeId): uint32 | null {
    if (absence(link.program, arm) || loanForm(link.program, arm, false).whole) {
        return null;
    }
    const representative = link.names.families.groups.layout(union);
    const member = link.names.families.arm(union, arm);
    let position: uint32 = 0;
    for (let i: uint32 = 0; i < link.program.types.memberCount(representative); i += 1) {
        const before = link.program.types.member(representative, i);
        if (before.same(member)) {
            return position;
        }
        if (!absence(link.program, before) && !loanForm(link.program, before, false).whole) {
            position += 1;
        }
    }
    throw new Error("A view lost its borrowed arm in the declaration");
}

// How many origins a view of the union carries.
export function viewOrigins(link: Link, union: TypeId): uint32 {
    const type = link.names.families.groups.layout(union);
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const arm = link.program.types.member(type, i);
        if (!absence(link.program, arm) && !loanForm(link.program, arm, false).whole) {
            count += 1;
        }
    }
    return count;
}

export function viewArm(link: mut<Link>, union: TypeId, arm: TypeId): Id<Type> {
    if (wrappedArm(link.program, union, arm) || absence(link.program, arm)) {
        return choiceArm(link, union, arm);
    }
    const position = viewPosition(link, union, arm);
    if (position === null) {
        return loanType(link, arm, false);
    }
    const from = link.plain(readOrigin(position));
    if (spanArm(link, arm)) {
        return link.typeOf1(intrinsicStringSpan, from);
    }
    const target = payloadType(link, union, arm);
    return link.typeOf2(intrinsicPointer, target, from);
}

function selector(link: mut<Link>, union: TypeId, arm: TypeId, value: ExpressionId, view: boolean): ExpressionId {
    const inside = view && is<Receiver>(link.tree.expressions.at(value));
    const prior = link.inside;
    if (inside) {
        link.inside = true;
    }
    const type = view ? viewArm(link, union, arm) : choiceArm(link, union, arm);
    link.inside = prior;
    return typeValue(link.tree, type);
}

export function choiceType(link: mut<Link>, type: TypeId, view: boolean): Id<Type> {
    const binding = link.library("std.utils", "Variant");
    let arms = new IdList<Type>();
    const representative = link.names.families.groups.layout(type);
    for (let i: uint32 = 0; i < link.program.types.memberCount(representative); i += 1) {
        const payload = link.program.types.member(representative, i);
        const arm = representative.same(type) ? payload : link.names.families.source.arm(type, payload);
        if (arm === null) {
            throw new Error("A Variant argument lost its shared payload");
        }
        arms.append(view ? viewArm(link, type, arm) : choiceArm(link, type, arm));
    }
    const inputs = link.tree.types.run(arms);
    return link.tree.types.add(new Type(binding, inputs));
}

function nativeType(link: mut<Link>, type: TypeId): ExpressionId {
    const name = valueType(link, type);
    return typeValue(link.tree, name);
}

function choiceItem(link: mut<Link>, type: TypeId, arm: TypeId, value: ExpressionId): ExpressionId {
    let item = value;
    if (absence(link.program, arm) && is<AbsentLiteral>(link.tree.expressions.at(value))) {
        const none = nativeType(link, arm);
        item = invoke0(link.tree, none);
    } else if (!absence(link.program, arm) && link.tree.form(value).contextual) {
        const width = nativeType(link, arm);
        item = invoke1(link.tree, width, value);
    }
    if (wrappedArm(link.program, type, arm)) {
        const name = choiceArm(link, type, arm);
        const make = typeValue(link.tree, name);
        item = invoke1(link.tree, make, item);
    }
    return item;
}

export function makeRead(
    link: mut<Link>,
    union: TypeId,
    form: Id<Type>,
    arm: TypeId,
    value: ExpressionId,
): ExpressionId {
    const item = choiceItem(link, union, arm, value);
    const shell = typeValue(link.tree, form);
    return invoke1(link.tree, shell, item);
}

export function makeChoice(link: mut<Link>, type: TypeId, arm: TypeId, value: ExpressionId): ExpressionId {
    const item = choiceItem(link, type, arm, value);
    const payload = choiceType(link, type, false);
    const variant = typeValue(link.tree, payload);
    const inside = invoke1(link.tree, variant, item);
    const owner = link.genericOwner;
    const target = owner !== null && owner.same(type) ? receiverType(link, type) : valueType(link, type);
    const shell = typeValue(link.tree, target);
    return invoke1(link.tree, shell, inside);
}

function payload(link: mut<Link>, value: ExpressionId): ExpressionId {
    const row = link.tree.expressions.at(value);
    const place = is<Take>(row) ? row.place : value;
    return member(link.tree, place, "payload");
}

export function testChoice(
    link: mut<Link>,
    union: TypeId,
    value: ExpressionId,
    arm: TypeId,
    view: boolean,
): ExpressionId {
    // A test after a narrowing can ask for an arm that the remaining union does not have.
    if (!hasArm(link, union, arm)) {
        return link.tree.addExpression(new TruthLiteral(false));
    }
    if (view && !is<Receiver>(link.tree.expressions.at(value)) && viewPosition(link, union, arm) !== null) {
        const name = viewName(link, union, arm, true);
        return method0(link.tree, value, name);
    }
    const inside = payload(link, value);
    const isa = member(link.tree, inside, "isa");
    const type = selector(link, union, arm, value, view);
    const callee = link.tree.addExpression(new Subscript(isa, type));
    return invoke0(link.tree, callee);
}

// self.payload^.unwrap[String]()
export function takeChoice(link: mut<Link>, union: TypeId, arm: TypeId, value: ExpressionId): ExpressionId {
    if (plainType(link.program, arm)) {
        return readChoice(link, union, value, arm, false);
    }
    const whole = payload(link, value);
    const inside = take(link.tree, whole);
    const unwrap = member(link.tree, inside, "unwrap");
    const type = selector(link, union, arm, value, false);
    const callee = link.tree.addExpression(new Subscript(unwrap, type));
    const item = invoke0(link.tree, callee);
    if (!wrappedArm(link.program, union, arm)) {
        return item;
    }
    const inner = member(link.tree, item, "value");
    return take(link.tree, inner);
}

export function readChoice(
    link: mut<Link>,
    union: TypeId,
    value: ExpressionId,
    arm: TypeId,
    view: boolean,
): ExpressionId {
    if (view && !is<Receiver>(link.tree.expressions.at(value)) && viewPosition(link, union, arm) !== null) {
        const name = viewName(link, union, arm, false);
        const result = method0(link.tree, value, name);
        return spanArm(link, arm) ? link.tree.asSpan(result) : result;
    }
    const inside = payload(link, value);
    const type = selector(link, union, arm, value, view);
    const item = link.tree.addExpression(new Subscript(inside, type));
    if (view && spanArm(link, arm)) {
        return link.tree.asSpan(item);
    }
    return wrappedArm(link.program, union, arm) ? member(link.tree, item, "value") : item;
}

// The one arm of a union with `null` that this function owns. It runs only where the value is there.
function optionalArm(link: mut<Link>, arm: TypeId, value: ExpressionId): ExpressionId {
    const moved = take(link.tree, value);
    const item = runtimeCall(link, runtimeTakeOption, moved);
    return link.layout.boxes.has(arm) ? method0(link.tree, item, "take") : item;
}

// Whether the union has the arm.
export function hasArm(link: Link, union: TypeId, arm: TypeId): boolean {
    for (let i: uint32 = 0; i < link.program.types.memberCount(union); i += 1) {
        if (arm.same(link.program.types.member(union, i))) {
            return true;
        }
    }
    return false;
}

// A conditional pop must stay inside the present branch. Bind the result as one argument there.
function present(link: mut<Link>, from: TypeId, to: TypeId): Id<Binding> {
    const known = link.promotions.lookup(from.position, to.position);
    if (known !== null) {
        return new Id<Binding>(known);
    }
    const binding = link.tree.bindings.add(new Binding("present"));
    link.promotions.insert(from.position, to.position, binding.position);
    const input = link.tree.bindings.add(new Binding("value"));
    const value = reference(link.tree, input);
    const fields = fieldChoice(link, from);
    const optional = onlyArm(link.program, from) !== null;
    const typed = fieldChoice(link, to) && !recordChoice(link, to);
    const narrow = onlyArm(link.program, to) !== null;
    let statements = new IdList<Statement>();
    let result: ExpressionId | null = null;
    for (let i = link.program.types.memberCount(from); i > 0; i -= 1) {
        const arm = link.program.types.member(from, i - 1);
        // A test before the conversion has excluded an arm that the new type does not have.
        if (!hasArm(link, to, arm)) {
            continue;
        }
        let item = value;
        if (optional) {
            item = absence(link.program, arm) ? link.tree.addExpression(absent) : optionalArm(link, arm, value);
        } else if (!fields) {
            item = readChoice(link, from, value, arm, false);
        } else if (absence(link.program, arm) && !link.layout.releasing.requiresPlan(from)) {
            item = link.tree.addExpression(absent);
        } else {
            const moved = take(link.tree, value);
            const taking = takeName(link, from, arm);
            item = method0(link.tree, moved, taking);
        }
        let one = item;
        if (narrow) {
            const form = valueType(link, to);
            const make = typeValue(link.tree, form);
            one = invoke1(link.tree, make, item);
        } else {
            one = typed ? insertField(link, to, arm, item) : makeChoice(link, to, arm, item);
        }
        if (optional && absence(link.program, arm)) {
            const missing = link.tree.addExpression(new Unary(operatorNot, value));
            let empty = new IdList<Statement>();
            const consumed = take(link.tree, value);
            const end = method0(link.tree, consumed, "deinit_assert_empty");
            empty.append(link.tree.addStatement(new Evaluate(end, true)));
            empty.append(link.tree.addStatement(new Return(one)));
            const branch = link.tree.block(empty);
            statements.append(link.tree.addStatement(new If(missing, branch, null)));
        } else if (result === null) {
            result = one;
        } else {
            let test = value;
            if (fields && !recordChoice(link, from)) {
                const tag = member(link.tree, value, "tag");
                const code = link.names.families.tag(link.program, from, arm);
                const expected = integer(link.tree, code);
                test = binary(link.tree, operatorEqual, tag, expected);
            } else {
                test = testChoice(link, from, value, arm, false);
            }
            result = link.tree.addExpression(new Choice(test, one, result));
        }
    }
    if (result === null) {
        throw new Error("Missing union alternatives");
    }
    const type = valueType(link, from);
    let inputs = new IdList<Parameter>();
    inputs.append(
        link.tree.parameters.add(new Parameter(fields || optional ? conventionOwn : conventionRead, input, type)),
    );
    const parameters = link.tree.parameters.run(inputs);
    const output = valueType(link, to);
    statements.append(link.tree.addStatement(new Return(result)));
    const body = link.tree.block(statements);
    link.item(new FunctionItem(binding, new Routine(parameters, new Outcome(output, null), body, false, null)));
    return binding;
}

export function presentChoice(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    const binding = present(link, from, to);
    const callee = reference(link.tree, binding);
    return invoke1(link.tree, callee, value);
}
