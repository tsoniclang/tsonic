import { type RuntimeRole, roleFailureHost } from "@source/facts";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { Error, type mut, type uint32 } from "@platform/core";
import { type Kind, kindInt32, kindString, kindVoid } from "@types/domains/domains";
import { concat, decimal } from "../../platform/format.js";
import { Binding } from "../../tree/binding.js";
import { Choice, type Expression, Specialize } from "../../tree/expression.js";
import { runtimeFailure } from "../../runtime/catalog.js";
import { faultFile } from "../../runtime/files.js";
import { absent } from "../../tree/literal.js";
import { armTag } from "../../layout/union.js";
import { armPlace, UnionBase } from "../expressions/unions.js";
import type { TypeId } from "@types/rows/type-rows";
import { intrinsicInt, intrinsicOptional } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import { operatorEqual, operatorOr } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import { Outcome, Parameter, type Type } from "../../tree/type.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke,
    invoke0,
    invoke1,
    invoke3,
    member,
    named,
    reference,
    method0,
    typeValue,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { inputForm, valueType } from "../types/typing.js";

// Lowering §22.2. Typed platform routines for closed runtime operations.

function specialized(link: mut<Link>, module: string, name: string, element: Id<Type>): ExpressionId {
    let types = new IdList<Type>();
    types.append(element);
    const run = link.tree.types.run(types);
    const operation = link.library(module, name);
    return link.tree.addExpression(new Specialize(operation, run));
}

function pointer(link: mut<Link>, id: ExternalId, inputs: IdList<Expression>, body: mut<IdList<Statement>>): void {
    const signature = link.program.external(id).signature;
    const address = link.program.input(link.program.at(signature.inputs, 0)).type;
    const payload = link.program.types.argument(address, 0);
    const element = valueType(link, payload);
    const size = specialized(link, "std.sys", "size_of", element);
    const stride = invoke0(link.tree, size);
    const width = link.plain(intrinsicInt);
    const cast = typeValue(link.tree, width);
    const count = invoke1(link.tree, cast, inputs.at(signature.inputs.count - 1));
    const zero = integer(link.tree, 0);
    const empty = binary(link.tree, operatorEqual, count, zero);
    const unit = binary(link.tree, operatorEqual, stride, zero);
    const skip = binary(link.tree, operatorOr, empty, unit);
    let none = new IdList<Statement>();
    none.append(link.tree.addStatement(new Return(null)));
    const first = link.tree.block(none);
    body.append(link.tree.addStatement(new If(skip, first, null)));
    // A-2327. The caller supplies two live disjoint prefixes of this element count.
    const name = link.library("std.memory", "unsafe_memcpy");
    const copy = reference(link.tree, name);
    const dest = named(link.tree, "dest", inputs.at(0));
    const source = named(link.tree, "src", inputs.at(1));
    const amount = named(link.tree, "count", count);
    const value = invoke3(link.tree, copy, dest, source, amount);
    body.append(link.tree.addStatement(new Evaluate(value, true)));
}

// The selected union is a loan. Read a payload only under its own tag.
function detail(link: mut<Link>, code: ExpressionId, union: TypeId, kind: Kind): ExpressionId {
    for (let i: uint32 = 0; i < link.program.types.memberCount(union); i += 1) {
        const type = link.program.types.member(union, i);
        if (!link.program.types.kind(type).same(kind)) {
            continue;
        }
        const tag = member(link.tree, code, "tag");
        const number = integer(link.tree, armTag(link.program, type));
        const present = binary(link.tree, operatorEqual, tag, number);
        const payload = armPlace(link, new UnionBase(union, code, true), type);
        const owned = kind.same(kindString) ? method0(link.tree, payload, "copy") : payload;
        const value = valueType(link, type);
        const optional = link.typeOf1(intrinsicOptional, value);
        const make = typeValue(link.tree, optional);
        const some = invoke1(link.tree, make, owned);
        const none = link.tree.addExpression(absent);
        const empty = invoke1(link.tree, make, none);
        return link.tree.addExpression(new Choice(present, some, empty));
    }
    throw new Error("Missing checked host failure code arm");
}

function host(link: mut<Link>, id: ExternalId, names: IdList<Expression>): ExpressionId {
    const inputs = link.program.external(id).signature.inputs;
    const input = link.program.input(link.program.at(inputs, 1));
    const code = names.at(1);
    const union = input.type;
    let given = new IdList<Expression>();
    given.append(names.at(0));
    given.append(detail(link, code, union, kindInt32));
    given.append(detail(link, code, union, kindString));
    given.append(names.at(2));
    given.append(names.at(3));
    const name = link.library(faultFile, "raiseHost");
    const callee = reference(link.tree, name);
    return invoke(link.tree, callee, given);
}

function adapter(link: mut<Link>, id: ExternalId, role: RuntimeRole): Id<Binding> {
    const signature = link.program.external(id).signature;
    let parameters = new IdList<Parameter>();
    let names = new IdList<Expression>();
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = link.program.input(link.program.at(signature.inputs, i));
        const form = inputForm(link, input.type, input.content);
        const name = link.tree.bindings.add(new Binding(concat("argument", decimal(i))));
        parameters.append(link.tree.parameters.add(new Parameter(form.convention, name, form.type)));
        names.append(reference(link.tree, name));
    }
    let body = new IdList<Statement>();
    const raises = roleFailureHost.same(role);
    if (raises) {
        const call = host(link, id, names);
        body.append(link.tree.addStatement(new Evaluate(call, true)));
    } else {
        pointer(link, id, names, body);
    }
    const error = raises ? link.runtimeType(runtimeFailure) : null;
    const result = link.program.types.kind(signature.result).same(kindVoid) ? null : valueType(link, signature.result);
    const statements = link.tree.block(body);
    const form = link.tree.parameters.run(parameters);
    const name = link.tree.bindings.add(new Binding(concat("platform_call_", decimal(id.position))));
    link.item(new FunctionItem(name, new Routine(form, new Outcome(result, error), statements, false, null)));
    return name;
}

export function localCall(link: mut<Link>, id: ExternalId, role: RuntimeRole, given: IdList<Expression>): ExpressionId {
    let position = link.localAdapters.lookup(id.position, 0);
    if (position === null) {
        const inside = link.inside;
        link.inside = false;
        position = adapter(link, id, role).position;
        link.inside = inside;
        link.localAdapters.insert(id.position, 0, position);
    }
    const callee = reference(link.tree, new Id<Binding>(position));
    return invoke(link.tree, callee, given);
}
