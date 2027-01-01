import { headerChanges } from "../frame/origins.js";
import { copyValue } from "../values/arm.js";
import { intrinsicBool } from "../../tree/intrinsic.js";

import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { loanForm } from "../../layout/loan.js";
import { runtimeFailure, runtimeTakeOption } from "../../runtime/catalog.js";
import { absence } from "../../layout/union.js";
import { type Binding, temporary } from "../../tree/binding.js";
import { receiver } from "../../tree/expression.js";
import { intrinsicNoneType, intrinsicOptional, intrinsicRead, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { copyNever, copySilent, copyWritten, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Assign, Evaluate, If, Inferred, Return, type Statement } from "../../tree/statement.js";
import {
    conventionMake,
    conventionOwn,
    conventionEnd,
    conventionRead,
    SignatureInput,
    Outcome,
    Parameter,
    InteriorOrigin,
    readOrigin,
    Type,
} from "../../tree/type.js";
import { runtimeCall } from "../adapters/apply.js";
import { damaged } from "../adapters/runtime.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke0,
    reference,
    load,
    member,
    method0,
    take,
    text,
    typeValue,
} from "../frame/expression.js";
import { concreteField, heldRead, holding } from "../frame/held.js";
import type { Link } from "../frame/link.js";
import {
    choiceArm,
    viewArm,
    choiceType,
    makeChoice,
    makeRead,
    readChoice,
    recordChoice,
    takeChoice,
    testChoice,
} from "../values/choice.js";
import {
    boxedType,
    ownerPlace,
    fieldValue,
    itemName,
    viewName,
    makeFields,
    readField,
    scheduledBox,
    takeName,
} from "../values/fields.js";
import { releaseName } from "../../layout/view.js";
import { closeEnd, ending, openEnd, planned, structForm } from "../releases/ending.js";
import { loopParameter } from "../frame/arguments.js";
import {
    whichType,
    changesLoans,
    loanType,
    readsLoans,
    spanArm,
    payloadType,
    unionInputs,
    receiverType,
} from "./typing.js";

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
        const armField = itemName(link, type, other);
        const field = member(link.tree, self, armField);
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
    link.inside = true;
    const result = none ? link.plain(intrinsicNoneType) : payloadType(link, type, arm);
    link.inside = false;
    let value = self;
    if (none) {
        const make = typeValue(link.tree, result);
        value = invoke0(link.tree, make);
    } else if (recordChoice(link, type)) {
        value = takeChoice(link, type, arm, self);
    } else {
        const armField = itemName(link, type, arm);
        const field = member(link.tree, self, armField);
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
    const taking = takeName(link, type, arm);
    return method(link, taking, true, result, body);
}

function releaseFields(link: mut<Link>, type: TypeId): Method {
    const named = planned(link, type) ? openEnd(link) : null;
    let inputs = new IdList<Parameter>();
    const loop = link.layout.releaseLooped(type) ? loopParameter(link, inputs) : null;
    const self = link.tree.addExpression(receiver);
    const tag = member(link.tree, self, "tag");
    let body = new IdList<Statement>();
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const arm = link.program.types.member(type, i);
        const number = link.names.families.tag(link.program, type, arm);
        const code = integer(link.tree, number);
        const test = binary(link.tree, operatorEqual, tag, code);
        const owner = take(link.tree, self);
        const taking = takeName(link, type, arm);
        const value = method0(link.tree, owner, taking);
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
    const error = link.raises ?? (link.layout.releasing.throws(type) ? link.runtimeType(runtimeFailure) : null);
    const parameters = link.tree.parameters.run(inputs);
    const block = link.tree.block(body);
    const routine = new Routine(parameters, new Outcome(null, error), block, false, null);
    return named === null ? new Method(releaseName, conventionEnd, null, routine) : closeEnd(link, named, routine);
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
// The loan of one arm with a proven origin, for a union whose arms have different origins.
function wideArm(link: mut<Link>, arm: TypeId, place: ExpressionId): ExpressionId {
    if (spanArm(link, arm)) {
        return readField(link, arm, place);
    }
    const type = loanType(link, arm, false);
    if (!loanForm(link.program, arm, false).whole) {
        const pointer = holding(link, place, heldRead);
        return readsLoans(link, arm) && !changesLoans(link, arm) ? concreteField(link, type, pointer) : pointer;
    }
    return concreteField(link, type, place);
}

function transfer(link: mut<Link>, type: TypeId, arm: TypeId, self: ExpressionId, form: Conversion): ExpressionId {
    const read = form.read;
    if (absence(link.program, arm)) {
        return link.tree.addExpression(absent);
    }
    if (read) {
        const place = recordChoice(link, type)
            ? readChoice(link, type, self, arm, false)
            : fieldValue(link, type, self, arm);
        const child = ownerPlace(link, type, arm, place);
        return form.wide ? wideArm(link, arm, child) : readField(link, arm, child);
    }
    const place = readChoice(link, type, self, arm, true);
    const value =
        spanArm(link, arm) || loanForm(link.program, arm, false).whole ? place : load(link.tree, place, false);
    return copyValue(link, arm, value);
}

// `lent` gives a read of the union, `copied` a union of its own. A wide read has the origin that shared has proven.
class Conversion implements ImplicitlyCopyable {
    readonly read: boolean;
    readonly wide: boolean;
    constructor(read: boolean, wide: boolean) {
        this.read = read;
        this.wide = wide;
    }
}

function convert(link: mut<Link>, type: TypeId, result: Id<Type>, form: Conversion): Method | null {
    const read = form.read;
    const self = link.tree.addExpression(receiver);
    const tag = member(link.tree, self, "tag");
    let body = new IdList<Statement>();
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const arm = link.program.types.member(type, i);
        if (!read && !absence(link.program, arm) && !link.program.implicit(arm)) {
            continue;
        }
        let value = transfer(link, type, arm, self, form);
        let yes = new IdList<Statement>();
        if (form.wide && !absence(link.program, arm) && !loanForm(link.program, arm, false).whole) {
            const name = link.tree.bindings.add(temporary("loan", 1));
            yes.append(link.tree.addStatement(new Inferred(name, value, false)));
            value = reference(link.tree, name);
        }
        const output = read
            ? makeRead(link, type, result, arm, value)
            : recordChoice(link, type)
              ? makeChoice(link, type, arm, value)
              : makeFields(link, type, result, arm, value);
        yes.append(link.tree.addStatement(new Return(output)));
        const one = link.tree.block(yes);
        const number = link.names.families.tag(link.program, type, arm);
        const other = integer(link.tree, number);
        const test =
            !read || recordChoice(link, type)
                ? testChoice(link, type, self, arm, !read)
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

// Keep the test and projection on the view. Only it knows the arm's exact origin.
function query(link: mut<Link>, type: TypeId, arm: TypeId, test: boolean): Method {
    const self = link.tree.addExpression(receiver);
    const name = viewName(link, type, arm, test);
    // The records inside have the origins of the view as well.
    link.inside = true;
    const result = test ? link.plain(intrinsicBool) : viewArm(link, type, arm);
    link.inside = false;
    const value = test ? testChoice(link, type, self, arm, true) : readChoice(link, type, self, arm, true);
    let body = new IdList<Statement>();
    body.append(link.tree.addStatement(new Return(value)));
    return method(link, name, false, result, body);
}

function appendChanges(link: mut<Link>, type: TypeId, origins: mut<IdList<Type>>): void {
    const row = headerChanges(link, type);
    for (let i: uint32 = 0; row !== null && i < row.count; i += 1) {
        origins.append(link.tree.types.item(row, i));
    }
}

// Even None aliases its mutable payload at a fieldwise call. Only the active payload crosses this boundary.
export function activeConstructor(
    link: mut<Link>,
    fields: IdList<StructField>,
    number: uint32,
    active: string | null,
    content: SignatureInput,
): Method {
    let inputs = new IdList<Parameter>();
    const which = link.tree.bindings.add(temporary("which", 1));
    const label = whichType(link, number);
    inputs.append(link.tree.parameters.add(new Parameter(conventionRead, which, label)));
    const part = link.tree.bindings.add(temporary("payload", 1));
    inputs.append(link.tree.parameters.add(new Parameter(content.convention, part, content.type)));
    let body = new IdList<Statement>();
    const self = link.tree.addExpression(receiver);
    const discriminant = link.tree.fields.at(fields.at(0)).name;
    const tag = member(link.tree, self, discriminant);
    const literal = integer(link.tree, number);
    body.append(link.tree.addStatement(new Assign(tag, literal)));
    for (let i: uint32 = 1; i < fields.count(); i += 1) {
        const field = link.tree.fields.at(fields.at(i)).name;
        const target = member(link.tree, self, field);
        let value: ExpressionId;
        if (active !== null && field === active) {
            const input = reference(link.tree, part);
            value = content.convention.same(conventionOwn) ? take(link.tree, input) : input;
        } else {
            value = link.tree.addExpression(absent);
        }
        body.append(link.tree.addStatement(new Assign(target, value)));
    }
    const parameters = link.tree.parameters.run(inputs);
    const block = link.tree.block(body);
    const routine = new Routine(parameters, new Outcome(null, null), block, false, null);
    return new Method("__init__", conventionMake, null, routine);
}

function armConstructors(
    link: mut<Link>,
    type: TypeId,
    fields: IdList<StructField>,
    methods: mut<IdList<Method>>,
): void {
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const arm = link.program.types.member(type, i);
        const number = link.names.families.tag(link.program, type, arm);
        const none = absence(link.program, arm);
        const name = none ? null : itemName(link, type, arm);
        link.inside = true;
        const content = none
            ? link.plain(intrinsicNoneType)
            : link.layout.boxes.has(arm)
              ? boxedType(link, type, arm)
              : payloadType(link, type, arm);
        link.inside = false;
        const make = activeConstructor(link, fields, number, name, new SignatureInput(conventionOwn, content));
        methods.append(link.tree.methods.add(make));
    }
}

function writeFields(link: mut<Link>, type: TypeId, binding: Id<Binding>, companion: Id<Binding>, read: boolean): void {
    let fields = new IdList<StructField>();
    const native = read || recordChoice(link, type);
    const changes = changesLoans(link, type);
    const separate = !native && link.names.families.changes.separate(type);
    link.inside = read;
    const payload = native ? choiceType(link, type, read) : link.plain(intrinsicUInt32);
    link.inside = false;
    fields.append(link.tree.fields.add(new StructField(native ? "payload" : "tag", payload)));
    let methods = new IdList<Method>();
    const family = link.variables === null ? null : link.names.families.source.union(type);
    const pattern = family === null ? null : family.pattern;
    let origins = unionInputs(link, type, pattern);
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
        if (pointer) {
            if (read) {
                const test = query(link, type, arm, true);
                const projection = query(link, type, arm, false);
                methods.append(link.tree.methods.add(test));
                methods.append(link.tree.methods.add(projection));
            } else {
                const span = spanArm(link, arm);
                if (native) {
                    const child = choiceArm(link, type, arm);
                    origins.append(link.plain(new InteriorOrigin("payload", false, false, child, span)));
                } else {
                    const boxed = link.layout.boxes.has(arm);
                    const scheduled = boxed && scheduledBox(link, type);
                    const name = itemName(link, type, arm);
                    origins.append(link.plain(new InteriorOrigin(name, boxed, scheduled, null, span)));
                }
                if (count === 0 && changes) {
                    appendChanges(link, type, origins);
                }
            }
            count += 1;
        }
        if (native) {
            continue;
        }
        link.inside = true;
        const fieldName = itemName(link, type, arm);
        const content = link.layout.boxes.has(arm) ? boxedType(link, type, arm) : payloadType(link, type, arm);
        const optional = link.typeOf1(intrinsicOptional, content);
        link.inside = false;
        fields.append(link.tree.fields.add(new StructField(fieldName, optional)));
    }
    if (separate) {
        armConstructors(link, type, fields, methods);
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
        // A union without a loan has no origin of its own to name.
        const own = readsLoans(link, type) || changes;
        const from = own ? link.plain(readOrigin(0)) : link.plain(intrinsicRead);
        origins.append(from);
        if (changes) {
            appendChanges(link, type, origins);
        }
    }
    const params = link.tree.types.run(origins);
    const wide = !read && !native && count !== 0 && (readsLoans(link, type) || changes);
    const result = read
        ? receiverType(link, type)
        : wide && !changes
          ? loanType(link, type, false)
          : link.tree.types.add(new Type(companion, params));
    const conversion = convert(link, type, result, new Conversion(!read, wide));
    if (conversion !== null) {
        methods.append(link.tree.methods.add(conversion));
    }
    const copies = link.program.implicit(type) ? copyWritten : copyNever;
    let form = read
        ? new StructForm(true, headerChanges(link, type), copySilent, null, null)
        : structForm(link, type, copies);
    if (read && count > 1) {
        form.readOrigins = count;
    }
    const members = link.tree.fields.run(fields);
    const actions = link.tree.methods.run(methods);
    let item = new StructItem(binding, form, members, actions, null);
    item.variables = link.variables;
    link.item(item);
}

export function writeFieldChoice(link: mut<Link>, type: TypeId, binding: Id<Binding>, name: string): void {
    const companion = link.companion(type, name);
    const generic = link.names.families.applied(type);
    if (generic) {
        link.parameters(type, null);
    }
    writeFields(link, type, companion, companion, true);
    if (generic) {
        link.parameters(type, null);
    }
    writeFields(link, type, binding, companion, false);
    if (generic) {
        link.parameters(null, null);
    }
}
