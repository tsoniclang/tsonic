import { typed } from "../../layout/generic/spelling.js";
import { optionalPayload } from "@program/types/type-contents";
import { type Use } from "@program/targets/control/events";
import { type Call } from "@core/bodies/expressions";
import { type ImplicitlyCopyable } from "@platform/core";
import { Applied } from "../../tree/applied.js";
// The parameters of a function and what a call gives for them: first those of the class, then those of the function.
import { Id } from "@base/identity/id";
import type { BindingRef, ExpressionRef } from "@core/bodies/structure";
import { type InstanceKey, type ExternalKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { rowAt, rowCount } from "@platform/list";
import { Host, type SelectedBody, type Invocation, type Target } from "@program/targets/control/bodies";
import { type Subject, routineSubject } from "@program/targets/parameters/subject";
import { constraints, formConstraints } from "../../layout/generic/bounds.js";
import type { GenericForm } from "../../layout/generic/classes.js";
import { type NativeParameter, type Scopes, Written } from "../../layout/scopes.js";
import type { Shapes, ShapeTable } from "../../layout/size.js";
import { argumentTypes, itemPolicy, itemType, slotName, slotType, armType } from "../../layout/typing.js";
import type { Invoke } from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";
import type { Type } from "../../tree/type.js";
import type { TypeId } from "@types/rows/type-rows";
import { storedInput } from "../../layout/loan.js";
import { tagged } from "../../layout/union.js";
import type { Source } from "../frame/source.js";
import { openBody, expressionType, itemSlot } from "./declared.js";

// Opens the scope of a body and gives its function the parameters.
export function openParameters(shapes: Shapes, body: SelectedBody, scopes: mut<Scopes>, row: mut<Routine>): void {
    const program: borrow<Program> = shapes.program;
    const id = openBody(shapes, body);
    if (id === null) {
        return;
    }
    const table: borrow<ShapeTable> = shapes.table;
    const subject = routineSubject(program, shapes.selected, id);
    let taken = new Set<string>();
    const names = table.generics.routine(program, shapes.selected, table.definitions, id, taken);
    for (const name of taken) {
        row.taken.insert(name);
    }
    const owner = subject.owner;
    const form: borrow<GenericForm | null> = owner === null ? null : table.generics.form(owner);
    if (form !== null) {
        for (const name of form.list()) {
            row.ownerParameters.push(name);
        }
        row.ownerConstraints = formConstraints(shapes, form);
    }
    let own: NativeParameter[] = [];
    for (let i = subject.offset; i < subject.count; i += 1) {
        if (subject.alias(program, i) === null && !names[i].name.isEmpty()) {
            own.push(names[i]);
        }
    }
    for (const name of own) {
        row.ownParameters.push(name.name);
    }
    for (const name of own) {
        if (!name.policy.isEmpty()) {
            row.ownParameters.push(name.policy);
        }
    }
    row.ownConstraints = constraints(shapes, names, own);
    scopes.open(subject, move(names));
}

export function callArguments(
    source: Source,
    scopes: Scopes,
    id: ExpressionRef,
    target: Id<InstanceKey>,
    code: mut<Invoke>,
): void {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const caller = openBody(shapes, source.body);
    const key = caller === null ? null : shapes.table.definitions.call(caller, id);
    let applied = application(shapes, scopes, target, key);
    code.applied = move(applied);
}

// The class of a native operation that serves every application, as the calling body writes it.
function operationOwner(
    shapes: Shapes,
    body: SelectedBody,
    place: ExpressionRef,
    target: Id<ExternalKey>,
): Written | null {
    const owner = shapes.program.external(target).application.owner;
    if (owner === null || shapes.table.routines.operation(target) === null) {
        return null;
    }
    const caller = openBody(shapes, body);
    return new Written(caller === null ? null : shapes.table.definitions.expression(caller, place), owner, 0);
}

// An input of a call, or its result: the closed type, and where the called function declares it.
export class Passed implements ImplicitlyCopyable {
    readonly type: TypeId;
    // The input of a written function. Null for its result.
    readonly formal: BindingRef | null;
    // The position of the input of a native function, without the receiver. Null for its result.
    readonly index: uint32 | null;

    constructor(type: TypeId, formal: BindingRef | null, index: uint32 | null) {
        this.type = type;
        this.formal = formal;
        this.index = index;
    }
}

// The expression whose type names the class of a native operation: its receiver, or the new object.
export function calledOn(call: Call<Use, Invocation>, id: ExpressionRef): ExpressionRef {
    const receiver: borrow<Use | null> = call.receiver;
    return receiver === null ? id : receiver.expression;
}

// The type of an input or of the result of a native operation, as its class declares it.
export function operationSlot(
    source: Source,
    scopes: mut<Scopes>,
    place: ExpressionRef,
    target: Id<ExternalKey>,
    passed: Passed,
): Type {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const program: borrow<Program> = shapes.program;
    const input = passed.index;
    const closed = passed.type;
    const owner = operationOwner(shapes, source.body, place, target);
    const row = program.external(target);
    const pattern = row.pattern;
    if (owner === null || pattern === null) {
        return slotType(shapes, scopes, new Written(null, closed, 0));
    }
    if (input === null && row.constructs()) {
        return slotType(shapes, scopes, owner);
    }
    const declared = input === null ? program.types.resultType(pattern) : program.types.parameterType(pattern, input);
    const scope = scopes.enter(owner);
    return slotType(shapes, scopes, new Written(declared, closed, scope));
}

// A function with one body for each type, called for a parameter: KItems.Hash, and the K.
export class ChosenCall implements ImplicitlyCopyable {
    readonly method: string;
    readonly type: Type;

    constructor(method: string, type: Type) {
        this.method = method;
        this.type = type;
    }
}

export function chosenCall(
    shapes: Shapes,
    scopes: Scopes,
    body: SelectedBody,
    id: ExpressionRef,
    target: Id<InstanceKey>,
): ChosenCall | null {
    const table: borrow<ShapeTable> = shapes.table;
    const first = table.routines.chosen(target);
    const caller = first === null ? null : openBody(shapes, body);
    const key = caller === null ? null : table.definitions.call(caller, id);
    if (first === null || key === null) {
        return null;
    }
    const program: borrow<Program> = shapes.program;
    const actual = program.at(program.instance(target).application.actuals, 0);
    const type = slotType(shapes, scopes, new Written(program.types.argument(key.actuals, 0), actual, 0));
    return type.variable
        ? new ChosenCall(`default(${type.itemRelease}).${table.generics.member(first.position + 1)}`, type)
        : null;
}

// RItems.Next for value.next(n), where value has the type R of a parameter.
export function requiredCall(
    shapes: Shapes,
    scopes: Scopes,
    body: SelectedBody,
    id: ExpressionRef,
    target: Id<InstanceKey>,
): ChosenCall | null {
    const table: borrow<ShapeTable> = shapes.table;
    const caller = openBody(shapes, body);
    const key = caller === null ? null : table.routines.requirement(shapes.program, table.definitions, caller, id);
    const answer = shapes.selected.body(target.position, new Host());
    const receiver = answer.signature.receiver;
    if (key === null || receiver === null) {
        return null;
    }
    const type = slotType(shapes, scopes, new Written(key.owner, answer.binding(receiver).type, 0));
    return new ChosenCall(
        `default(${type.itemRelease}).${table.generics.member(table.routines.member(shapes.program, key))}`,
        type,
    );
}

// Whether the called function keeps a loan of its receiver. All answers of a policy take the receiver in one form.
export function keptReceiver(source: Source, id: ExpressionRef, target: Target): boolean {
    if (!is<Id<InstanceKey>>(target)) {
        return false;
    }
    const shapes: borrow<Shapes> = source.layout.shapes;
    const caller = openBody(shapes, source.body);
    const key =
        caller === null
            ? null
            : shapes.table.routines.requirement(shapes.program, shapes.table.definitions, caller, id);
    if (key !== null) {
        return source.layout.keptReceivers.contains(shapes.table.routines.member(shapes.program, key));
    }
    const body = shapes.body(shapes.selected.facts.bodies.instance(target));
    const receiver = body.signature.receiver;
    return receiver !== null && storedInput(shapes, body, receiver, armType(shapes, body.binding(receiver).type));
}

// The type of an input or of the result as the bound of the caller names it: Facts<K, V> for R extends Rule<K, V>.
function namedSlot(source: Source, id: ExpressionRef, passed: Passed, answer: SelectedBody): TypeId | null {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const table: borrow<ShapeTable> = shapes.table;
    const caller = openBody(shapes, source.body);
    const key = caller === null ? null : table.routines.requirement(shapes.program, table.definitions, caller, id);
    if (key === null || table.routines.openCall(table.routines.member(shapes.program, key)) === null) {
        return null;
    }
    const input = passed.formal;
    if (input === null) {
        return shapes.program.types.resultType(key.signature);
    }
    for (let i: uint32 = 0; i < rowCount(answer.signature.parameters); i += 1) {
        if (rowAt(answer.signature.parameters, i).position === input.position) {
            return shapes.program.types.parameterType(key.signature, i);
        }
    }
    return null;
}

// The type of an input or of the result, as the called function declares it: Maybe<uint> for the `V | null` of a Map.
export function formalSlot(
    source: Source,
    scopes: mut<Scopes>,
    id: ExpressionRef,
    target: Id<InstanceKey>,
    passed: Passed,
): Type {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const body: borrow<SelectedBody> = source.body;
    const input = passed.formal;
    const closed = passed.type;
    const program: borrow<Program> = shapes.program;
    const table: borrow<ShapeTable> = shapes.table;
    const required = requiredCall(shapes, scopes, body, id, target);
    if (required !== null) {
        const answer = shapes.selected.body(target.position, new Host());
        const receiver = answer.signature.receiver;
        const own = receiver !== null && answer.binding(receiver).type.same(closed);
        return own
            ? required.type
            : slotType(shapes, scopes, new Written(namedSlot(source, id, passed, answer), closed, 0));
    }
    if (!table.routines.open(target.position)) {
        const choice = chosenCall(shapes, scopes, body, id, target);
        return choice === null || input === null ? slotType(shapes, scopes, new Written(null, closed, 0)) : choice.type;
    }
    const caller = openBody(shapes, body);
    const key = caller === null ? null : table.definitions.call(caller, id);
    const owner = key === null ? null : key.owner;
    const subject: Subject = routineSubject(program, shapes.selected, target);
    let actuals: Written[] = [];
    for (let i: uint32 = 0; i < subject.count; i += 1) {
        const open =
            i < subject.offset
                ? owner === null
                    ? null
                    : program.types.argument(owner, i)
                : key === null
                  ? null
                  : program.types.argument(key.actuals, i - subject.offset);
        actuals.push(new Written(open, subject.actual(program, i), 0));
    }
    const written = new Id<InstanceKey>(table.routines.first(target.position));
    const declared = input === null ? table.definitions.result(written) : table.definitions.binding(written, input);
    const scope = scopes.enterCall(subject, move(actuals));
    let type = slotType(shapes, scopes, new Written(declared, closed, scope));
    type.interior = type.interior || interiorFormal(shapes, subject, target, declared);
    return type;
}

// Shared can select a narrower union for the input of one application. The one declaration has the written union.
export function formalType(shapes: Shapes, target: Id<InstanceKey>, input: BindingRef, closed: TypeId): TypeId {
    const table: borrow<ShapeTable> = shapes.table;
    if (!table.routines.open(target.position) || !tagged(shapes.program, closed)) {
        return closed;
    }
    const declared = table.definitions.binding(new Id<InstanceKey>(table.routines.first(target.position)), input);
    return declared === null || shapes.program.types.open(declared) ? closed : declared;
}

// Whether the function reads the value of this parameter through `ref`, since another application needs it.
function interiorFormal(shapes: Shapes, subject: Subject, target: Id<InstanceKey>, declared: TypeId | null): boolean {
    const program: borrow<Program> = shapes.program;
    const value = declared === null ? null : (optionalPayload(program, declared) ?? declared);
    const position = value === null ? null : subject.position(program, value);
    if (position === null) {
        return false;
    }
    const owner = subject.owner;
    if (position < subject.offset && owner !== null) {
        return shapes.table.interiors.lookup(program.types.nominalOwner(owner).position, position) !== null;
    }
    const declaration = program.generic(target);
    return (
        declaration !== null && shapes.table.interiors.lookup(declaration.position, position - subject.offset) !== null
    );
}

// One application of a function. A call from outside a body, such as a function value, gives the closed types.
export function application(shapes: Shapes, scopes: Scopes, target: Id<InstanceKey>, key: InstanceKey | null): Applied {
    const program: borrow<Program> = shapes.program;
    const table: borrow<ShapeTable> = shapes.table;
    let result = new Applied(table.routines.first(target.position));
    if (!table.routines.open(target.position)) {
        return move(result);
    }
    const subject: Subject = routineSubject(program, shapes.selected, target);
    const owner = subject.owner;
    if (owner !== null && table.generics.form(owner) !== null) {
        const declared = key === null ? null : key.owner;
        let types: Type[] = [];
        result.owner = argumentTypes(shapes, scopes, new Written(declared, owner, 0), types);
    }
    const declaration = program.generic(target);
    if (declaration === null) {
        return move(result);
    }
    let names: string[] = [];
    let policies: string[] = [];
    for (let i = subject.offset; i < subject.count; i += 1) {
        const actual = subject.actual(program, i);
        if (subject.alias(program, i) !== null || !typed(program, actual)) {
            continue;
        }
        const at = i - subject.offset;
        const open = key === null ? null : program.types.argument(key.actuals, at);
        const item = itemType(shapes, scopes, new Written(open, actual, 0));
        if (item.policy !== null) {
            result.policies.push(item.policy);
        }
        names.push(slotName(item));
        if (table.generics.policies.has(declaration.position, at)) {
            policies.push(itemPolicy(shapes, item));
        }
    }
    for (const name of policies) {
        names.push(name);
    }
    result.own = move(names);
    return move(result);
}

// What an operation stores into a container has the form of its elements. Null if the receiver is no container.
export function elementSlot(source: Source, scopes: Scopes, receiver: Use, type: TypeId): Type | null {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const owner = expressionType(shapes, scopes, source.body, receiver.expression);
    if (owner.viewItem.isEmpty() || owner.optional) {
        return null;
    }
    const item = itemSlot(shapes, scopes, owner, type);
    return item.keyword === owner.viewItem ? item : null;
}

// The form of a value that a machine operation stores outside of a container.
export function storedSlot(source: Source, scopes: Scopes, id: ExpressionRef, use: Use, type: TypeId): Type {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const body: borrow<SelectedBody> = source.body;
    const own = expressionType(shapes, scopes, body, use.expression);
    if (body.expression(use.expression).type.same(type)) {
        return own;
    }
    // An exchange hands out the value that was there, so its result has the type of the place.
    return body.expression(id).type.same(type) ? expressionType(shapes, scopes, body, id) : armType(shapes, type);
}
