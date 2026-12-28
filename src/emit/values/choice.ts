import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { kindBoolean } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { absence, tagged } from "../../layout/union.js";
import { Binding } from "../../tree/binding.js";
import { Choice, Subscript, Take } from "../../tree/expression.js";
import { FunctionItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Return, type Statement } from "../../tree/statement.js";
import { conventionRead, Outcome, Parameter, Type } from "../../tree/type.js";
import { type ExpressionId, invoke0, invoke1, member, reference, typeValue } from "../frame/expression.js";
import { bare } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { valueType } from "../types/typing.js";

// The nominal type of an index or entry can coincide with another native arm.
export function nativeChoice(link: Link, type: TypeId): boolean {
    if (link.gpu.device !== null || !tagged(link.program, type)) return false;
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const arm = link.program.types.member(type, i);
        const kind = link.program.types.kind(arm);
        if (!kind.numeric() && !kind.same(kindBoolean) && !absence(link.program, arm)) return false;
    }
    return true;
}

export function choiceType(link: mut<Link>, type: TypeId): Id<Type> {
    const binding = link.library("std.utils", "Variant");
    let arms = new IdList<Type>();
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const arm = link.program.types.member(type, i);
        arms.append(valueType(link, arm));
    }
    const inputs = link.tree.types.run(arms);
    return link.tree.types.add(new Type(binding, inputs));
}

function nativeType(link: mut<Link>, type: TypeId): ExpressionId {
    const name = valueType(link, type);
    return typeValue(link.tree, name);
}

export function makeChoice(link: mut<Link>, type: TypeId, arm: TypeId, value: ExpressionId): ExpressionId {
    let item = value;
    if (absence(link.program, arm)) {
        const none = nativeType(link, arm);
        item = invoke0(link.tree, none);
    } else if (bare(link, value)) {
        const width = nativeType(link, arm);
        item = invoke1(link.tree, width, value);
    }
    const payload = choiceType(link, type);
    const variant = typeValue(link.tree, payload);
    const inside = invoke1(link.tree, variant, item);
    const shell = nativeType(link, type);
    return invoke1(link.tree, shell, inside);
}

function payload(link: mut<Link>, value: ExpressionId): ExpressionId {
    const row = link.tree.expressions.at(value);
    const place = is<Take>(row) ? row.place : value;
    return member(link.tree, place, "payload");
}

export function testChoice(link: mut<Link>, value: ExpressionId, arm: TypeId): ExpressionId {
    const inside = payload(link, value);
    const isa = member(link.tree, inside, "isa");
    const type = nativeType(link, arm);
    const callee = link.tree.expressions.add(new Subscript(isa, type));
    return invoke0(link.tree, callee);
}

export function readChoice(link: mut<Link>, value: ExpressionId, arm: TypeId): ExpressionId {
    const inside = payload(link, value);
    const type = nativeType(link, arm);
    return link.tree.expressions.add(new Subscript(inside, type));
}

// A conditional pop must stay inside the present branch. Bind the result as one argument there.
function present(link: mut<Link>, from: TypeId, to: TypeId): Id<Binding> {
    const known = link.promotions.lookup(from.position, to.position);
    if (known !== null) return new Id<Binding>(known);
    const binding = link.tree.bindings.add(new Binding("present"));
    link.promotions.insert(from.position, to.position, binding.position);
    const input = link.tree.bindings.add(new Binding("value"));
    const value = reference(link.tree, input);
    let result: ExpressionId | null = null;
    for (let i = link.program.types.memberCount(from); i > 0; i -= 1) {
        const arm = link.program.types.member(from, i - 1);
        const item = readChoice(link, value, arm);
        const one = makeChoice(link, to, arm, item);
        if (result === null) result = one;
        else {
            const test = testChoice(link, value, arm);
            result = link.tree.expressions.add(new Choice(test, one, result));
        }
    }
    if (result === null) throw new Error("Missing union alternatives");
    const type = valueType(link, from);
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionRead, input, type)));
    const parameters = link.tree.parameters.run(inputs);
    const output = valueType(link, to);
    let statements = new IdList<Statement>();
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
