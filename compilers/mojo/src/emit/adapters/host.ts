import type { FailurePlan } from "@program/targets/selection/failure";
// Lowering §24.2. Keep the wire ordinal separate from the tag of a program union.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { Error, move, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt } from "../../layout/class.js";
import { onlyArm } from "../../layout/union.js";
import { concat, decimal } from "../../platform/format.js";
import { runtimeLendmaybe } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicNever, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual, operatorIs, operatorNotEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Raise, Return, type Statement, Variable } from "../../tree/statement.js";
import { conventionRead, Outcome, Parameter, type Type } from "../../tree/type.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke1,
    invoke3,
    member,
    method0,
    reference,
    text,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { inputForm, valueType } from "../types/typing.js";
import { inUnion, someValue, widenValue } from "../values/arm.js";
import { newObject, runtimeCall } from "./apply.js";
import { damaged } from "./runtime.js";

function stop(link: mut<Link>, message: string): Id<Statement> {
    const reason = text(link.tree, message);
    const abort = damaged(link, reason);
    return link.tree.addStatement(new Evaluate(abort, true));
}

function withoutKind(link: mut<Link>, factory: ExpressionId, inputs: IdList<Expression>): Id<Statement> {
    const none = link.tree.expressions.add(absent);
    const missing = binary(link.tree, operatorIs, inputs.at(0), none);
    const tag = member(link.tree, inputs.at(1), "tag");
    const zero = integer(link.tree, 0);
    const hasCode = binary(link.tree, operatorNotEqual, tag, zero);
    let invalid = new IdList<Statement>();
    invalid.append(stop(link, "Host error code without a kind"));
    const bad = link.tree.block(invalid);
    let body = new IdList<Statement>();
    body.append(link.tree.addStatement(new If(hasCode, bad, null)));
    const value = invoke3(link.tree, factory, inputs.at(2), inputs.at(3), none);
    body.append(link.tree.addStatement(new Raise(value)));
    const plain = link.tree.block(body);
    return link.tree.addStatement(new If(missing, plain, null));
}

function decoder(link: mut<Link>, kind: TypeId, plan: FailurePlan): Id<Binding> {
    const position = link.tree.bindings.add(new Binding("ordinal"));
    const ordinal = reference(link.tree, position);
    const number = link.plain(intrinsicUInt32);
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionRead, position, number)));
    let body = new IdList<Statement>();
    for (let i: uint32 = 0; i < plan.count(); i += 1) {
        const index = integer(link.tree, i);
        const same = binary(link.tree, operatorEqual, ordinal, index);
        const arm = plan.kind(i);
        const empty = newObject(link, arm, new IdList<Expression>());
        const selected = widenValue(link, arm, kind, empty);
        let armBody = new IdList<Statement>();
        armBody.append(link.tree.addStatement(new Return(selected)));
        const found = link.tree.block(armBody);
        body.append(link.tree.addStatement(new If(same, found, null)));
    }
    body.append(stop(link, "Host error kind out of range"));
    const result = valueType(link, kind);
    const block = link.tree.block(body);
    const form = link.tree.parameters.run(inputs);
    const name = link.tree.bindings.add(new Binding("hostKind"));
    link.item(new FunctionItem(name, new Routine(form, new Outcome(result, null), block, false, null)));
    return name;
}

function withKind(
    link: mut<Link>,
    body: mut<IdList<Statement>>,
    factory: ExpressionId,
    inputs: IdList<Expression>,
    plan: FailurePlan,
    host: TypeId,
): void {
    const optional = plan.detail;
    const kind = fieldAt(link.program, host, 0).type;
    const decode = decoder(link, kind, plan);
    const callee = reference(link.tree, decode);
    const ordinal = method0(link.tree, inputs.at(0), "value");
    const selected = invoke1(link.tree, callee, ordinal);
    const codeType = fieldAt(link.program, host, 1).type;
    const code = inUnion(link, codeType, inputs.at(1));
    let fields = new IdList<Expression>();
    fields.append(selected);
    fields.append(code);
    const detail = newObject(link, host, move(fields));
    const present = someValue(link, host, optional, detail);
    const local = link.tree.bindings.add(new Binding("detail"));
    const form = valueType(link, optional);
    body.append(link.tree.addStatement(new Variable(local, form, present)));
    const value = reference(link.tree, local);
    const loan = runtimeCall(link, runtimeLendmaybe, value);
    const failure = invoke3(link.tree, factory, inputs.at(2), inputs.at(3), loan);
    body.append(link.tree.addStatement(new Raise(failure)));
}

export function writeHost(link: mut<Link>, id: ExternalId, plan: FailurePlan, failure: Id<Type>): void {
    const signature = link.program.external(id).signature;
    let inputs = new IdList<Expression>();
    let parameters = new IdList<Parameter>();
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = link.program.input(link.program.at(signature.inputs, i));
        const form = inputForm(link, input.type, input.content);
        const name = link.tree.bindings.add(new Binding(concat("argument", decimal(i))));
        parameters.append(link.tree.parameters.add(new Parameter(form.convention, name, form.type)));
        inputs.append(reference(link.tree, name));
    }
    const host = onlyArm(link.program, plan.detail);
    if (host === null) {
        throw new Error("Expected a checked optional host detail");
    }
    const binding = link.instance(plan.factory);
    const factory = reference(link.tree, binding);
    let statements = new IdList<Statement>();
    statements.append(withoutKind(link, factory, inputs));
    withKind(link, statements, factory, inputs, plan, host);
    const result = link.plain(intrinsicNever);
    const body = link.tree.block(statements);
    const form = link.tree.parameters.run(parameters);
    const name = link.tree.bindings.add(new Binding("raiseHost"));
    link.item(new FunctionItem(name, new Routine(form, new Outcome(result, failure), body, false, null)));
}
