import type { Operation } from "../../layout/contracts.js";
import { forwarded } from "../../layout/step-input.js";
import { headerChanges } from "../frame/origins.js";
import { passStep } from "../releases/input.js";
import { suppliedPosition } from "./parameters.js";
import { type Layout } from "../../layout/layout.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { Error, is, type borrow, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Host } from "@program/targets/control/bodies";
import { kindString, kindVoid } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { loanForm } from "../../layout/loan.js";
import { runtimeFailure, runtimeLendany } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { type Expression, Member, Specialize, Invoke } from "../../tree/expression.js";
import { operatorEqual } from "../../tree/operator.js";
import { intrinsicMovable, intrinsicPointer, intrinsicRebind, intrinsicStringSpan } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { If, Return, type Statement } from "../../tree/statement.js";
import {
    conventionRead,
    conventionChange,
    Outcome,
    Parameter,
    Type,
    TypeParameter,
    Associated,
    MethodType,
    SignatureInput,
    type OriginName,
} from "../../tree/type.js";
import { routineSubject } from "@program/targets/parameters/subject";
import { binary, type ExpressionId, placeType, invoke, load, reference, typeValue } from "../frame/expression.js";
import { rebound } from "../frame/held.js";
import type { Link } from "../frame/link.js";
import { readLoan, inputForm, valueType, declaredType, writtenArgument, inferredArgument } from "./typing.js";

// The loan of the parameter as the body for one type takes it. Mojo checks that both types are the same.
function opened(link: mut<Link>, actual: TypeId, origin: Id<Type>, value: ExpressionId): ExpressionId {
    if (link.program.types.kind(actual).same(kindString)) {
        const span = link.typeOf1(intrinsicStringSpan, origin);
        return rebound(link, intrinsicRebind, span, value);
    }
    const type = valueType(link, actual);
    if (loanForm(link.program, actual, false).whole) {
        return rebound(link, intrinsicRebind, type, value);
    }
    const pointer = link.typeOf2(intrinsicPointer, type, origin);
    const loan = rebound(link, intrinsicRebind, pointer, value);
    return load(link.tree, loan, false);
}

// def hash[K: Movable, …](key: ReadOf[K, …]) -> UInt32:
//     comptime if K == String: return hash_string(rebind[StringSpan[…]](key))
// A body with parameters calls it where each type has a body of its own.
export function writeChooser(link: mut<Link>, layout: Layout, first: InstanceId): void {
    const formals = link.names.families.source.formals(first);
    const written: string | null = rowCount(formals) === 0 ? null : rowAt(formals, 0).name;
    const word = written === null ? "Element" : link.names.spelling.type(written);
    const variable = link.tree.bindings.add(new Binding(word));
    const bound = link.plain(intrinsicMovable);
    let variables = new IdList<TypeParameter>();
    variables.append(link.tree.typeParameters.add(new TypeParameter(variable, bound, null)));
    const all = link.tree.typeParameters.run(variables);
    const own = link.plain(variable);
    const body = layout.selected.body(layout.bodies.instance(first), new Host());
    let inputs = new IdList<Parameter>();
    let names = new IdList<Expression>();
    let origins = new IdList<Type>();
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const input = body.binding(rowAt(body.signature.parameters, i));
        const given: string = input.name ?? "value";
        const name = link.localName(given);
        const origin = link.loanOrigin(given);
        const form = readLoan(link, own, origin);
        inputs.append(link.tree.parameters.add(new Parameter(conventionRead, name, form)));
        names.append(reference(link.tree, name));
        origins.append(origin);
    }
    const members = link.names.families.choices(link.program, layout, first);
    let fails = false;
    let rest: Block | null = null;
    for (let i = members.count(); i > 0; i -= 1) {
        const id = members.at(i - 1);
        fails = fails || layout.selected.body(layout.bodies.instance(id), new Host()).signature.fails;
        const actual = link.program.at(link.program.instance(id).application.actuals, 0);
        let values = new IdList<Expression>();
        for (let j: uint32 = 0; j < names.count(); j += 1) {
            values.append(opened(link, actual, origins.at(j), names.at(j)));
        }
        const callee = calledRoutine(link, id, null, null);
        const call = invoke(link.tree, callee, values);
        let answer = new IdList<Statement>();
        answer.append(link.tree.addStatement(new Return(call)));
        const yes = link.tree.block(answer);
        if (rest === null) {
            rest = yes;
            continue;
        }
        const type = valueType(link, actual);
        const left = typeValue(link.tree, own);
        const right = typeValue(link.tree, type);
        let choice = new If(binary(link.tree, operatorEqual, left, right), yes, rest);
        choice.compileTime = true;
        let chain = new IdList<Statement>();
        chain.append(link.tree.addStatement(choice));
        rest = link.tree.block(chain);
    }
    if (rest === null) {
        throw new Error("A choice by type needs a body");
    }
    const result = body.signature.result.type;
    const output = link.program.types.kind(result).same(kindVoid) ? null : valueType(link, result);
    const error = fails ? link.runtimeType(runtimeFailure) : null;
    const parameters = link.tree.parameters.run(inputs);
    const name = link.chooser(first);
    let item = new FunctionItem(name, new Routine(parameters, new Outcome(output, error), rest, false, null));
    item.variables = link.signature(all);
    link.item(item);
}

// These parameters have no runtime representation. They follow the types used in their signatures.
export function bindOperations(link: mut<Link>, layout: Layout, id: InstanceId): void {
    const variables = link.variables;
    const count = link.names.families.contracts.operands.count(id);
    if (variables === null || count === 0) {
        return;
    }
    let parameters = new IdList<TypeParameter>();
    for (let i: uint32 = 0; i < variables.count; i += 1) {
        parameters.append(link.tree.typeParameters.item(variables, i));
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const op = link.names.families.contracts.operands.at(id, i);
        const signature = operationType(link, layout, op);
        const word = link.program.instance(op.method).name;
        const name = link.localName(word);
        link.operationBindings.append(name);
        parameters.append(link.tree.typeParameters.add(new TypeParameter(name, signature, null)));
    }
    link.variables = link.tree.typeParameters.run(parameters);
}

function operationType(link: mut<Link>, layout: Layout, op: Operation): Id<Type> {
    const body = layout.selected.body(op.method.position, new Host());
    const receiver = body.signature.receiver;
    if (receiver === null) {
        throw new Error("Missing operation receiver");
    }
    const row = body.binding(receiver);
    const type = declaredType(link, op.declared, row.type);
    const input = new SignatureInput(row.mode.mutable() ? conventionChange : conventionRead, type);
    let parameters = new IdList<Parameter>();
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const param = body.binding(rowAt(body.signature.parameters, i));
        const form = inputForm(link, param.type, param.mode);
        const name = link.localName(param.name);
        parameters.append(link.tree.parameters.add(new Parameter(form.convention, name, form.type)));
    }
    const args = link.tree.parameters.run(parameters);
    const result = body.signature.result.type;
    const value = link.program.types.kind(result).same(kindVoid) ? null : valueType(link, result);
    const error = body.signature.fails ? link.runtimeType(runtimeFailure) : null;
    return link.plain(new MethodType(input, args, new Outcome(value, error), true));
}

function passOperations(
    link: mut<Link>,
    target: InstanceId,
    source: InstanceKey | null,
    args: mut<IdList<Type>>,
): void {
    const caller = link.genericRoutine;
    const count = link.names.families.contracts.operands.count(target);
    for (let i: uint32 = 0; i < count; i += 1) {
        const op = link.names.families.contracts.operands.at(target, i);
        if (caller !== null && source !== null) {
            const left = routineSubject(link.program, link.layout.selected, caller);
            const right = routineSubject(link.program, link.layout.selected, target);
            const declared = forwarded(link.program, left, right, source, op.declared);
            const at = declared === null ? null : link.names.families.contracts.operands.find(caller, declared, op.key);
            if (at !== null) {
                const binding = link.operationBindings.at(at);
                args.append(link.plain(binding));
                continue;
            }
        }
        const owner = link.program.instance(target).application.owner;
        const index = link.names.families.variable(owner, target, op.position);
        if (index === null) {
            throw new Error("Missing operation subject");
        }
        const subject = args.at(index);
        const answer = operationValue(link, op.method, subject);
        args.append(answer);
    }
}

// A method address already carries Self. A module function which writes through the receiver
// takes its origin arguments in the same order as the fields of the receiver type.
function operationValue(link: mut<Link>, method: InstanceId, subject: Id<Type>): Id<Type> {
    const name = link.names.methods.name(method);
    if (name !== null) {
        return link.plain(new Associated(subject, name));
    }
    const binding = link.instance(method);
    const layout: borrow<Layout> = link.layout;
    const body = layout.selected.body(method.position, new Host());
    const receiver = body.signature.receiver;
    if (receiver === null) {
        throw new Error("Missing operation subject");
    }
    const row = body.binding(receiver);
    if (!row.mode.mutable() || link.names.records.order(body).writesThrough.at(receiver.position) === 0) {
        return link.plain(binding);
    }
    const owner: TypeId = row.type;
    const origins = headerChanges(link, owner);
    if (origins === null) {
        return link.plain(binding);
    }
    let actuals = new IdList<Type>();
    for (let i: uint32 = 0; i < origins.count; i += 1) {
        const slot = link.tree.types.at(link.tree.types.item(origins, i)).name;
        if (!is<OriginName>(slot)) {
            throw new Error("Missing operation origin");
        }
        actuals.append(link.plain(new Associated(subject, slot.name)));
    }
    const run = link.tree.types.run(actuals);
    return link.tree.types.add(new Type(binding, run));
}

// Only an input that actually exposes its type can supply an anonymous argument.
// ReadOf is a conditional alias. In that case use the place that was lent.
function callType(
    link: mut<Link>,
    target: InstanceId,
    position: uint32,
    type: Id<Type>,
    values: IdList<Expression> | null,
): Id<Type> {
    const inferred = inferredArgument(link, type);
    if (inferred.same(type)) {
        return type;
    }
    const body = link.layout.selected.body(link.layout.bodies.instance(target), new Host());
    const subject = routineSubject(link.program, link.layout.selected, target);
    const receiver = body.signature.receiver !== null;
    if (receiver && position < subject.offset && !suppliedPosition(link, target, position)) {
        return inferred;
    }
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const declared = body.binding(rowAt(body.signature.parameters, i)).declared;
        if (declared === null || !subject.names(link.program, declared, position)) {
            continue;
        }
        const index: uint32 = receiver ? i + 1 : i;
        const direct = subject.position(link.program, declared);
        if (direct !== null && direct === position && values !== null && index < values.count()) {
            const value = values.at(index);
            if (link.names.families.contracts.operands.uses(target, position)) {
                const place = placeType(link.tree, value);
                if (place !== null) {
                    return link.plain(place);
                }
            }
            const row = link.tree.expressions.at(value);
            if (is<Invoke>(row) && link.calls(value, runtimeLendany)) {
                const source = link.tree.expressions.item(row.inputs, 0);
                const place = placeType(link.tree, source);
                if (place !== null) {
                    return link.plain(place);
                }
            }
        }
        return inferred;
    }
    return type;
}

// find[Self.K, Self.V], with the arguments as the caller writes them.
export function calledRoutine(
    link: mut<Link>,
    target: InstanceId,
    source: InstanceKey | null,
    values: IdList<Expression> | null,
): ExpressionId {
    const binding = link.instance(target);
    if (link.names.families.routine(target)) {
        const key = link.program.instance(target).application;
        let argumentsList = new IdList<Type>();
        const owner = key.owner;
        if (owner !== null) {
            const declared = source === null ? null : source.owner;
            for (let i: uint32 = 0; i < link.program.types.argumentCount(owner); i += 1) {
                if (link.names.families.variable(owner, target, i) === null) {
                    continue;
                }
                const open = writtenArgument(link, declared, i);
                const actual = link.program.types.argument(owner, i);
                const type = declaredType(link, open, actual);
                argumentsList.append(callType(link, target, i, type, values));
            }
        }
        const offset: uint32 = owner === null ? 0 : link.program.types.argumentCount(owner);
        for (let i: uint32 = 0; i < key.actuals.count; i += 1) {
            if (link.names.families.variable(owner, target, offset + i) === null) {
                continue;
            }
            const open = source === null ? null : link.program.types.argument(source.actuals, i);
            const actual = link.program.at(key.actuals, i);
            const type = declaredType(link, open, actual);
            argumentsList.append(callType(link, target, offset + i, type, values));
        }
        passStep(link, target, source, argumentsList);
        passOperations(link, target, source, argumentsList);
        const run = link.tree.types.run(argumentsList);
        return link.tree.addExpression(new Specialize(binding, run));
    }
    return reference(link.tree, binding);
}

export function calledMethod(
    link: mut<Link>,
    target: InstanceId,
    name: string,
    source: InstanceKey | null,
    values: IdList<Expression>,
): ExpressionId {
    const owner = link.program.instance(target).application.owner;
    let args = new IdList<Type>();
    const count: uint32 =
        owner !== null && link.program.types.applied(owner) ? link.program.types.argumentCount(owner) : 0;
    for (let i: uint32 = 0; owner !== null && i < count; i += 1) {
        if (suppliedPosition(link, target, i)) {
            const declared = source === null ? null : source.owner;
            const open = writtenArgument(link, declared, i);
            const argument = link.program.types.argument(owner, i);
            const type = declaredType(link, open, argument);
            args.append(callType(link, target, i, type, values));
        }
    }
    const parameters = args.count() === 0 ? null : link.tree.types.run(args);
    return link.tree.addExpression(new Member(values.at(0), name, parameters));
}
