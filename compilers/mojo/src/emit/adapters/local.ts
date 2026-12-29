// Lowering §22.2. Typed platform routines for closed runtime operations.
import { type RuntimeRole, roleFailureClaim } from "@source/facts";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { type mut, type uint32 } from "@platform/core";
import { kindVoid } from "@types/domains/domains";
import { concat, decimal } from "../../platform/format.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, Specialize } from "../../tree/expression.js";
import { intrinsicInt } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import { operatorEqual, operatorOr } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Assign, Evaluate, If, Return, type Statement } from "../../tree/statement.js";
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
    truth,
    typeValue,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { inputForm, valueType } from "../types/typing.js";

function specialized(link: mut<Link>, module: string, name: string, element: Id<Type>): ExpressionId {
    let types = new IdList<Type>();
    types.append(element);
    const run = link.tree.types.run(types);
    const operation = link.library(module, name);
    return link.tree.expressions.add(new Specialize(operation, run));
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
    if (roleFailureClaim.same(role)) {
        // §24.6. The caller owns this report through the whole update.
        const marked = member(link.tree, names.at(0), "offered");
        let already = new IdList<Statement>();
        const no = truth(link.tree, false);
        already.append(link.tree.addStatement(new Return(no)));
        const stop = link.tree.block(already);
        body.append(link.tree.addStatement(new If(marked, stop, null)));
        const yes = truth(link.tree, true);
        body.append(link.tree.addStatement(new Assign(marked, yes)));
        body.append(link.tree.addStatement(new Return(yes)));
    } else {
        pointer(link, id, names, body);
    }
    const result = link.program.types.kind(signature.result).same(kindVoid) ? null : valueType(link, signature.result);
    const statements = link.tree.block(body);
    const form = link.tree.parameters.run(parameters);
    const name = link.tree.bindings.add(new Binding(concat("platform_call_", decimal(id.position))));
    link.item(new FunctionItem(name, new Routine(form, new Outcome(result, null), statements, false, null)));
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
