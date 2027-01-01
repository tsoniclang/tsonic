import { loanForm, loanView } from "../../layout/loan.js";
import { damaged } from "./apply.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { move, type mut, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import { kindVoid } from "@types/domains/domains";
import { concat, decimal } from "../../platform/format.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, Specialize } from "../../tree/expression.js";
import { intrinsicLen, intrinsicNoneType, intrinsicUInt64 } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import { operatorNotEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import { Outcome, Parameter, TextName, type Type, TypeParameter } from "../../tree/type.js";
import { binary, type ExpressionId, invoke, method0, reference, text } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { inputForm, spanFrom, valueType } from "../types/typing.js";
import { plainInvoke } from "./view.js";

// Lowering §23.1. One checked declaration, one fixed system call.

// This is an installation or caller error. A no-failure callee cannot acquire a catchable exit.
function checkLength(link: mut<Link>, span: ExpressionId, count: ExpressionId): Id<Statement> {
    const length = plainInvoke(link, intrinsicLen, span);
    const size = plainInvoke(link, intrinsicUInt64, length);
    const wrong = binary(link.tree, operatorNotEqual, size, count);
    const message = text(link.tree, "Foreign byte count differs from span length");
    const stop = damaged(link, message);
    let body = new IdList<Statement>();
    body.append(link.tree.addStatement(new Evaluate(stop, true)));
    const failure = link.tree.block(body);
    return link.tree.addStatement(new If(wrong, failure, null));
}

function argumentsOf(
    link: mut<Link>,
    id: ExternalId,
    names: IdList<Expression>,
    body: mut<IdList<Statement>>,
): IdList<Expression> {
    let inputs = new IdList<Expression>();
    for (let i: uint32 = 0; i < names.count(); i += 1) {
        const value = names.at(i);
        const slot = rowAt(link.program.external(id).rules.inputs.parameters, i).byteCount;
        if (slot === null) {
            inputs.append(value);
        } else {
            body.append(checkLength(link, value, names.at(slot)));
            // Span.as_ref preserves the loan. The callee may touch only the checked range, never an empty one.
            inputs.append(method0(link.tree, value, "as_ref"));
        }
    }
    return move(inputs);
}

function invocation(
    link: mut<Link>,
    symbol: string,
    result: Id<Type> | null,
    inputs: IdList<Expression>,
): ExpressionId {
    let types = new IdList<Type>();
    types.append(link.plain(new TextName(symbol, null)));
    types.append(result === null ? link.plain(intrinsicNoneType) : result);
    const run = link.tree.types.run(types);
    // Exception 21. Part 14 checked the fixed signature, explicit obligation and nonretention.
    const binding = link.library("std.ffi", "external_call");
    const callee = link.tree.addExpression(new Specialize(binding, run));
    return invoke(link.tree, callee, inputs);
}

function adapter(link: mut<Link>, id: ExternalId, symbol: string): Id<Binding> {
    const signature = link.program.external(id).signature;
    let variables = new IdList<TypeParameter>();
    let parameters = new IdList<Parameter>();
    let names = new IdList<Expression>();
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = link.program.input(link.program.at(signature.inputs, i));
        const form = inputForm(link, input.type, input.content);
        const name = link.tree.bindings.add(new Binding(concat("argument", decimal(i))));
        let type = form.type;
        if (input.content.mutable() && loanForm(link.program, input.type, true).same(loanView)) {
            const parameter = link.writableParameter(variables.count());
            variables.append(parameter);
            const origin = link.tree.typeParameters.at(parameter).binding;
            const from = link.plain(origin);
            type = spanFrom(link, type, from);
        }
        parameters.append(link.tree.parameters.add(new Parameter(form.convention, name, type)));
        names.append(reference(link.tree, name));
    }
    const empty = link.program.types.kind(signature.result).same(kindVoid);
    const result = empty ? null : valueType(link, signature.result);
    let statements = new IdList<Statement>();
    const inputs = argumentsOf(link, id, names, statements);
    const call = invocation(link, symbol, result, inputs);
    if (empty) {
        statements.append(link.tree.addStatement(new Evaluate(call, true)));
    } else {
        statements.append(link.tree.addStatement(new Return(call)));
    }
    const body = link.tree.block(statements);
    const form = link.tree.parameters.run(parameters);
    const name = link.tree.bindings.add(new Binding(concat("archive_call_", decimal(id.position))));
    let item = new FunctionItem(name, new Routine(form, new Outcome(result, null), body, false, null));
    if (variables.count() !== 0) {
        item.variables = link.tree.typeParameters.run(variables);
    }
    link.item(move(item));
    return name;
}

export function archiveCall(link: mut<Link>, id: ExternalId, symbol: string, given: IdList<Expression>): ExpressionId {
    let position = link.localAdapters.lookup(id.position, 0);
    if (position === null) {
        const inside = link.inside;
        link.inside = false;
        position = adapter(link, id, symbol).position;
        link.inside = inside;
        link.localAdapters.insert(id.position, 0, position);
    }
    const callee = reference(link.tree, new Id<Binding>(position));
    return invoke(link.tree, callee, given);
}
