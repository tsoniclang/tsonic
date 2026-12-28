// Lowering §30.1. Native optionals own each arm and its empty state.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { loanForm } from "../../layout/loan.js";
import { plainType } from "../../layout/shape.js";
import { absence, armTag } from "../../layout/union.js";
import type { Binding } from "../../tree/binding.js";
import { receiver } from "../../tree/expression.js";
import { intrinsicOptional, intrinsicPointer, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { copyNever, copySilent, copyWritten, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import { conventionEnd, conventionRead, Outcome, type Parameter, InteriorOrigin, readOrigin, Type } from "../../tree/type.js";
import { damaged } from "../adapters/runtime.js";
import { binary, type ExpressionId, integer, invoke1, load, member, method0, text } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { fieldValue, itemName, makeFields, readField, takeName } from "../values/fields.js";
import { structForm } from "../releases/ending.js";
import { loanType, typeOf1, typeOf2, valueType } from "./typing.js";

function method(link: mut<Link>, name: string, consume: boolean, result: Id<Type>, body: IdList<Statement>): Method {
    const parameters = link.tree.parameters.run(new IdList<Parameter>());
    const block = link.tree.block(body);
    const routine = new Routine(parameters, new Outcome(result, null), block, false, null);
    return new Method(name, consume ? conventionEnd : conventionRead, null, routine);
}

function takeField(link: mut<Link>, arm: TypeId): Method {
    const self = link.tree.expressions.add(receiver);
    const field = member(link.tree, self, itemName(arm));
    const value = method0(link.tree, field, "take");
    let body = new IdList<Statement>();
    body.append(link.tree.addStatement(new Return(value)));
    const result = valueType(link, arm);
    return method(link, takeName(arm), true, result, body);
}

// Copying a loan is legal only on the copyable alternatives of the checked view.
function transfer(link: mut<Link>, arm: TypeId, self: ExpressionId, read: boolean): ExpressionId {
    if (absence(link.program, arm)) return link.tree.expressions.add(absent);
    const place = fieldValue(link, self, arm);
    if (read) {
        const value = readField(link, arm, place);
        const optional = link.tree.expressions.add(intrinsicOptional);
        return invoke1(link.tree, optional, value);
    }
    const value = loanForm(link.program, arm, false).whole ? place : load(link.tree, place, false);
    return plainType(link.program, arm) ? value : method0(link.tree, value, "copy");
}

function convert(link: mut<Link>, type: TypeId, result: Id<Type>, read: boolean): Method | null {
    const self = link.tree.expressions.add(receiver);
    const tag = member(link.tree, self, "tag");
    let body = new IdList<Statement>();
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const arm = link.program.types.member(type, i);
        if (!read && !absence(link.program, arm) && !link.program.copies(arm)) continue;
        const value = transfer(link, arm, self, read);
        const output = makeFields(link, type, result, arm, value);
        let yes = new IdList<Statement>();
        yes.append(link.tree.addStatement(new Return(output)));
        const one = link.tree.block(yes);
        const number = armTag(link.program, arm);
        const other = integer(link.tree, number);
        const test = binary(link.tree, operatorEqual, tag, other);
        body.append(link.tree.addStatement(new If(test, one, null)));
    }
    if (body.count() === 0) return null;
    const reason = text(link.tree, "Union tag outside the checked alternatives");
    const failure = damaged(link, reason);
    body.append(link.tree.addStatement(new Evaluate(failure, true)));
    return method(link, read ? "lent" : "copied", false, result, body);
}

function writeFields(link: mut<Link>, type: TypeId, binding: Id<Binding>, companion: Id<Binding>, read: boolean): void {
    let fields = new IdList<StructField>();
    const tag = link.plain(intrinsicUInt32);
    fields.append(link.tree.fields.add(new StructField("tag", tag)));
    let methods = new IdList<Method>();
    let origins = new IdList<Type>();
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const arm = link.program.types.member(type, i);
        if (absence(link.program, arm)) continue;
        link.inside = true;
        const pointer = !loanForm(link.program, arm, false).whole;
        let content = valueType(link, arm);
        if (read && pointer) {
            const from = link.plain(readOrigin(count));
            content = typeOf2(link, intrinsicPointer, content, from);
        } else if (read) content = loanType(link, arm, false);
        if (pointer) {
            if (!read) origins.append(link.plain(new InteriorOrigin(itemName(arm))));
            count += 1;
        }
        const optional = typeOf1(link, intrinsicOptional, content);
        link.inside = false;
        fields.append(link.tree.fields.add(new StructField(itemName(arm), optional)));
        if (!read) {
            const take = takeField(link, arm);
            methods.append(link.tree.methods.add(take));
        }
    }
    if (!read && count === 0) {
        const from = link.plain(readOrigin(0));
        origins.append(from);
    }
    const params = link.tree.types.run(origins);
    const result = read ? valueType(link, type) : link.tree.types.add(new Type(companion, params));
    const conversion = convert(link, type, result, !read);
    if (conversion !== null) methods.append(link.tree.methods.add(conversion));
    const copies = link.program.copies(type) ? copyWritten : copyNever;
    let form = read ? new StructForm(true, false, copySilent, null, null) : structForm(link, type, copies);
    if (read && count > 1) form.readOrigins = count;
    const members = link.tree.fields.run(fields);
    const actions = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, members, actions, null));
}

export function writeFieldChoice(link: mut<Link>, type: TypeId, binding: Id<Binding>, name: string): void {
    const companion = link.common(name);
    writeFields(link, type, companion, companion, true);
    writeFields(link, type, binding, companion, false);
}
