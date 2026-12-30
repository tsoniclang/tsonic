import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { loanForm } from "../../layout/loan.js";
import { plainType } from "../../layout/shape.js";
import { runtimeFailure, runtimeTakeOption } from "../../runtime/catalog.js";
import { absence, armTag } from "../../layout/union.js";
import type { Binding } from "../../tree/binding.js";
import { receiver } from "../../tree/expression.js";
import { intrinsicNoneType, intrinsicOptional, intrinsicPointer, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { copyNever, copySilent, copyWritten, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import {
    conventionEnd,
    conventionRead,
    Outcome,
    type Parameter,
    InteriorOrigin,
    readOrigin,
    originChange,
    Type,
} from "../../tree/type.js";
import { runtimeCall } from "../adapters/apply.js";
import { damaged } from "../adapters/runtime.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke0,
    invoke1,
    load,
    member,
    method0,
    take,
    text,
    typeValue,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { choiceArm, choiceType, makeChoice, readChoice, recordChoice, testChoice } from "../values/choice.js";
import { boxedType, fieldValue, itemName, makeFields, readField, scheduledBox, takeName } from "../values/fields.js";
import { ending, structForm } from "../releases/ending.js";
import { changesLoans, loanType, loopParameter, valueType } from "./typing.js";

// Lowering §30.1. Native optionals own each arm and its empty state.

function method(link: mut<Link>, name: string, consume: boolean, result: Id<Type>, body: IdList<Statement>): Method {
    const parameters = link.tree.parameters.run(new IdList<Parameter>());
    const block = link.tree.block(body);
    const routine = new Routine(parameters, new Outcome(result, null), block, false, null);
    return new Method(name, consume ? conventionEnd : conventionRead, null, routine);
}

// Each arm that needs an end is empty, except the one that is taken.
function closeArms(link: mut<Link>, type: TypeId, taken: TypeId | null, body: mut<IdList<Statement>>): void {
    const self = link.tree.addExpression(receiver);
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const other = link.program.types.member(type, i);
        if ((taken !== null && other.same(taken)) || !link.layout.releasing.requiresPlan(other)) {
            continue;
        }
        const field = member(link.tree, self, itemName(other));
        const owner = take(link.tree, field);
        const empty = method0(link.tree, owner, "deinit_assert_empty");
        body.append(link.tree.addStatement(new Evaluate(empty, true)));
    }
}

// §30.2. Close the inactive explicit fields before giving the selected owner to its caller.
function takeField(link: mut<Link>, type: TypeId, arm: TypeId): Method {
    const self = link.tree.addExpression(receiver);
    let body = new IdList<Statement>();
    if (link.layout.releasing.requiresPlan(type)) {
        closeArms(link, type, arm, body);
    }
    const none = absence(link.program, arm);
    const result = none ? link.plain(intrinsicNoneType) : valueType(link, arm);
    let value = self;
    if (none) {
        const make = typeValue(link.tree, result);
        value = invoke0(link.tree, make);
    } else if (recordChoice(link, type)) {
        const place = readChoice(link, type, self, arm);
        value = plainType(link.program, arm) ? place : method0(link.tree, place, "copy");
    } else {
        const field = member(link.tree, self, itemName(arm));
        if (link.layout.releasing.requiresPlan(arm)) {
            const owner = take(link.tree, field);
            value = runtimeCall(link, runtimeTakeOption, owner);
        } else {
            value = method0(link.tree, field, "take");
        }
        if (link.layout.boxes.has(arm)) {
            const method = scheduledBox(link, type) ? "take" : "into_inner";
            value = method0(link.tree, value, method);
        }
    }
    body.append(link.tree.addStatement(new Return(value)));
    return method(link, takeName(arm), true, result, body);
}

function releaseFields(link: mut<Link>, type: TypeId): Method {
    let inputs = new IdList<Parameter>();
    const loop = link.layout.releaseLooped(type) ? loopParameter(link, inputs) : null;
    const self = link.tree.addExpression(receiver);
    const tag = member(link.tree, self, "tag");
    let body = new IdList<Statement>();
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const arm = link.program.types.member(type, i);
        const number = armTag(link.program, arm);
        const code = integer(link.tree, number);
        const test = binary(link.tree, operatorEqual, tag, code);
        const owner = take(link.tree, self);
        const value = method0(link.tree, owner, takeName(arm));
        let branch = new IdList<Statement>();
        const end = ending(link, arm, value, loop);
        branch.append(link.tree.addStatement(end));
        branch.append(link.tree.addStatement(new Return(null)));
        const one = link.tree.block(branch);
        body.append(link.tree.addStatement(new If(test, one, null)));
    }
    const reason = text(link.tree, "Invalid tag at the end of a union");
    const failure = damaged(link, reason);
    body.append(link.tree.addStatement(new Evaluate(failure, true)));
    const error = link.layout.releasing.throws(type) ? link.runtimeType(runtimeFailure) : null;
    const parameters = link.tree.parameters.run(inputs);
    const block = link.tree.block(body);
    const routine = new Routine(parameters, new Outcome(null, error), block, false, null);
    return new Method("release", conventionEnd, null, routine);
}

// def leave(deinit self): the plan has ended every arm that needs an end.
function leaveFields(link: mut<Link>, type: TypeId): Method {
    let body = new IdList<Statement>();
    closeArms(link, type, null, body);
    const parameters = link.tree.parameters.run(new IdList<Parameter>());
    const block = link.tree.block(body);
    const routine = new Routine(parameters, new Outcome(null, null), block, false, null);
    return new Method("leave", conventionEnd, null, routine);
}

// Copying a loan is legal only on the copyable alternatives of the checked view.
function transfer(link: mut<Link>, type: TypeId, arm: TypeId, self: ExpressionId, read: boolean): ExpressionId {
    if (absence(link.program, arm)) {
        return link.tree.addExpression(absent);
    }
    const place = read && recordChoice(link, type) ? readChoice(link, type, self, arm) : fieldValue(link, self, arm);
    if (read) {
        let child = place;
        if (link.layout.boxes.has(arm)) {
            child = scheduledBox(link, type) ? method0(link.tree, place, "at") : load(link.tree, place, null);
        }
        const value = readField(link, arm, child);
        const optional = link.tree.addExpression(intrinsicOptional);
        return invoke1(link.tree, optional, value);
    }
    const value = loanForm(link.program, arm, false).whole ? place : load(link.tree, place, false);
    return plainType(link.program, arm) ? value : method0(link.tree, value, "copy");
}

function convert(link: mut<Link>, type: TypeId, result: Id<Type>, read: boolean): Method | null {
    const self = link.tree.addExpression(receiver);
    const tag = member(link.tree, self, "tag");
    let body = new IdList<Statement>();
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const arm = link.program.types.member(type, i);
        if (!read && !absence(link.program, arm) && !link.program.implicit(arm)) {
            continue;
        }
        const value = transfer(link, type, arm, self, read);
        const output =
            !read && recordChoice(link, type)
                ? makeChoice(link, type, arm, value)
                : makeFields(link, type, result, arm, value);
        let yes = new IdList<Statement>();
        yes.append(link.tree.addStatement(new Return(output)));
        const one = link.tree.block(yes);
        const number = armTag(link.program, arm);
        const other = integer(link.tree, number);
        const test =
            read && recordChoice(link, type)
                ? testChoice(link, type, self, arm)
                : binary(link.tree, operatorEqual, tag, other);
        body.append(link.tree.addStatement(new If(test, one, null)));
    }
    if (body.count() === 0) {
        return null;
    }
    const reason = text(link.tree, "Union tag outside the checked alternatives");
    const failure = damaged(link, reason);
    body.append(link.tree.addStatement(new Evaluate(failure, true)));
    return method(link, read ? "lent" : "copied", false, result, body);
}

function writeFields(link: mut<Link>, type: TypeId, binding: Id<Binding>, companion: Id<Binding>, read: boolean): void {
    let fields = new IdList<StructField>();
    const native = !read && recordChoice(link, type);
    const changes = changesLoans(link, type);
    const payload = native ? choiceType(link, type) : link.plain(intrinsicUInt32);
    fields.append(link.tree.fields.add(new StructField(native ? "payload" : "tag", payload)));
    let methods = new IdList<Method>();
    let origins = new IdList<Type>();
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const arm = link.program.types.member(type, i);
        const none = absence(link.program, arm);
        if (!read && (!none || link.layout.releasing.requiresPlan(type))) {
            const transfer = takeField(link, type, arm);
            methods.append(link.tree.methods.add(transfer));
        }
        if (none) {
            continue;
        }
        const pointer = !loanForm(link.program, arm, false).whole;
        if (native) {
            if (pointer) {
                const child = choiceArm(link, type, arm);
                origins.append(link.plain(new InteriorOrigin("payload", false, false, child)));
                if (count === 0 && changes) {
                    origins.append(link.plain(originChange));
                }
                count += 1;
            }
            continue;
        }
        link.inside = true;
        const boxed = link.layout.boxes.has(arm);
        let content = !read && boxed ? boxedType(link, type, arm) : valueType(link, arm);
        if (read && pointer) {
            const from = link.plain(readOrigin(count));
            content = link.typeOf2(intrinsicPointer, content, from);
        } else if (read) {
            content = loanType(link, arm, false);
        }
        if (pointer) {
            if (!read) {
                const scheduled = boxed && scheduledBox(link, type);
                origins.append(link.plain(new InteriorOrigin(itemName(arm), boxed, scheduled, null)));
                if (count === 0 && changes) {
                    origins.append(link.plain(originChange));
                }
            }
            count += 1;
        }
        const optional = link.typeOf1(intrinsicOptional, content);
        link.inside = false;
        fields.append(link.tree.fields.add(new StructField(itemName(arm), optional)));
    }
    if (
        !read &&
        link.layout.releasing.requiresPlan(type) &&
        link.layout.steps.at(type) === null &&
        link.layout.demand.release(type)
    ) {
        const release = releaseFields(link, type);
        methods.append(link.tree.methods.add(release));
    }
    if (!read && !native && link.layout.releasing.requiresPlan(type)) {
        const leave = leaveFields(link, type);
        methods.append(link.tree.methods.add(leave));
    }
    if (!read && count === 0) {
        const from = link.plain(readOrigin(0));
        origins.append(from);
        if (changes) {
            origins.append(link.plain(originChange));
        }
    }
    const params = link.tree.types.run(origins);
    const result = read ? valueType(link, type) : link.tree.types.add(new Type(companion, params));
    const conversion = convert(link, type, result, !read);
    if (conversion !== null) {
        methods.append(link.tree.methods.add(conversion));
    }
    const copies = link.program.implicit(type) ? copyWritten : copyNever;
    let form = read ? new StructForm(true, changes, copySilent, null, null) : structForm(link, type, copies);
    if (read && count > 1) {
        form.readOrigins = count;
    }
    const members = link.tree.fields.run(fields);
    const actions = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, members, actions, null));
}

export function writeFieldChoice(link: mut<Link>, type: TypeId, binding: Id<Binding>, name: string): void {
    const companion = link.common(name);
    writeFields(link, type, companion, companion, true);
    writeFields(link, type, binding, companion, false);
}
