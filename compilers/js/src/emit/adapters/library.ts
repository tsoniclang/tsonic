import { type RuntimeRole, roleTaskBackground, roleTaskSuspend, roleSimdLoad, roleSimdGather } from "@source/facts";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import type { TypeId } from "@types/rows/type-rows";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { ArrayShape, ListShape, type ObjectShape, replaceable } from "../../layout/model/shape.js";
import {
    accessMember,
    accessObject,
    type FieldLink,
    formMake,
    formNativeNew,
    formNew,
    formRead,
    formWrite,
    type FunctionLink,
} from "../../selection/library.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { Assign, Element, type Expression, FieldValue } from "../../tree/expression.js";
import { FunctionItem } from "../../tree/module.js";
import { operatorNotEqual } from "../../tree/operator.js";
import { plainRoutine, Routine } from "../../tree/routine.js";
import { Constant, Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import { Closed } from "../frame/closed.js";
import { present } from "../../selection/conversion.js";
import { answered, converted, guarded, Passage, protect } from "./convert.js";
import {
    binary,
    create,
    type ExpressionId,
    invoke,
    member,
    nothing,
    object,
    reference,
    returning,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { emptyArray, emptyList } from "../values/array.js";
import { TruthLiteral } from "../../tree/literal.js";
import { runtimeBackground, runtimeSuspend, runtimeGatherLanes, runtimeLoadLanes } from "../../runtime/catalog.js";

function stored(link: mut<Link>, target: ExpressionId, value: ExpressionId): Block {
    const write = link.tree.addExpression(new Assign(target, value));
    let statements = new IdList<Statement>();
    statements.append(link.tree.addStatement(new Evaluate(write)));
    const body = link.tree.block(statements);
    return protect(link, body);
}

// The function or the value of a link: a member of an object, what a module exports, or a member of that.
function reached(link: mut<Link>, row: FunctionLink, self: ExpressionId | null): ExpressionId {
    if (self !== null) {
        return member(link.tree, self, row.target.name);
    }
    const inside = row.target.access.same(accessMember);
    const binding = link.library(row.target, inside ? "library" : row.target.name);
    const module = reference(link.tree, binding);
    const value = inside ? member(link.tree, module, row.target.name) : module;
    const name = row.member;
    return name === null ? value : member(link.tree, value, name);
}

// The conversion of a value of a native file.
function nativeWay(link: Link, type: TypeId, taking: boolean): Passage {
    return new Passage(link.links.functions.native.at(type), type, taking);
}

// A function of a native file. A place is a base and a key, and everything else is converted if its type says so.
function passed(link: mut<Link>, types: Closed, id: ExternalId, row: FunctionLink): Routine {
    const external = types.program.external(id);
    const signature = external.signature;
    const method = row.target.access.same(accessObject);
    let parameters = new IdList<Binding>();
    let inputs = new IdList<Expression>();
    // Whether the object of a method is a place itself.
    const provided = new Closed(types.program, types.layout, null);
    let placed = false;
    for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
        const input = types.program.input(types.program.at(signature.inputs, position));
        const place = replaceable(types.program.types, input.type, input.content.local());
        const value = parameter(
            link,
            parameters,
            external.parameterName(position),
            signature.receiver && position === 0 ? "receiver" : "argument",
        );
        if (position === 0) {
            placed = method && place;
        }
        // The object of a method is the one that the file made.
        const own = place || (method && position === 0);
        const way = nativeWay(link, input.type, false);
        const context: borrow<Closed> = external.rules.input(position).executor === null ? types : provided;
        inputs.append(own ? value : converted(link, context, way, value));
        if (place) {
            inputs.append(parameter(link, parameters, null, "key"));
        }
    }
    const located = replaceable(types.program.types, signature.result, signature.content.local());
    if (located) {
        inputs.append(parameter(link, parameters, null, "result"));
    }
    const executor = types.executor;
    if (executor !== null) {
        parameters.append(executor);
        if (external.rules.effects.needsExecutor) {
            inputs.append(reference(link.tree, executor));
        }
    }
    let given = new IdList<Expression>();
    const own: uint32 = !method ? 0 : placed ? 2 : 1;
    for (let position = own; position < inputs.count(); position += 1) {
        given.append(inputs.at(position));
    }
    let self: ExpressionId | null = null;
    if (placed) {
        self = link.tree.addExpression(new Element(inputs.at(0), inputs.at(1)));
    } else if (method) {
        self = inputs.at(0);
    }
    const target = reached(link, row, self);
    const call = row.form.same(formNativeNew) ? create(link.tree, target, given) : invoke(link.tree, target, given);
    const way = nativeWay(link, signature.result, true);
    const body = located ? returning(link.tree, call) : answered(link, types, way, call);
    const run = link.tree.bindings.run(parameters);
    return new Routine(run, external.rules.effects.mayFail ? protect(link, body) : body);
}

function parameter(link: mut<Link>, parameters: mut<IdList<Binding>>, name: string | null, role: string): ExpressionId {
    const binding = link.tree.bindings.add(new Binding(name ?? role, name === null ? 1 : null));
    parameters.append(binding);
    return reference(link.tree, binding);
}

// A function or a value of a library. All values are converted on their way.
function carried(link: mut<Link>, types: Closed, id: ExternalId, row: FunctionLink): Routine {
    const external = types.program.external(id);
    const signature = external.signature;
    let parameters = new IdList<Binding>();
    let inputs = new IdList<Expression>();
    let self: ExpressionId | null = null;
    let part = link.links.functions.first(row.owner);
    for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
        const input = parameter(
            link,
            parameters,
            external.parameterName(position),
            signature.receiver && position === 0 ? "receiver" : "argument",
        );
        if (position === 0 && row.target.access.same(accessObject)) {
            self = input;
            continue;
        }
        const type = types.program.input(types.program.at(signature.inputs, position)).type;
        inputs.append(converted(link, types, new Passage(part, type, false), input));
        part = link.links.functions.conversions.after(part);
    }
    const executor = types.executor;
    if (executor !== null) {
        parameters.append(executor);
    }
    const result = new Passage(part, signature.result, true);
    const body = called(link, types, row, result, new Operands(self, move(inputs)));
    const run = link.tree.bindings.run(parameters);
    return new Routine(run, body);
}

// The object of a member, and the inputs after their conversion.
class Operands {
    readonly self: ExpressionId | null;
    readonly inputs: IdList<Expression>;

    constructor(self: ExpressionId | null, inputs: owned<IdList<Expression>>) {
        this.self = self;
        this.inputs = move(inputs);
    }
}

function called(link: mut<Link>, types: Closed, row: FunctionLink, result: Passage, operands: Operands): Block {
    const self = operands.self;
    const target = reached(link, row, self);
    if (row.form.same(formWrite)) {
        return stored(link, target, operands.inputs.at(0));
    }
    if (row.form.same(formRead)) {
        return guarded(link, types, result, target);
    }
    const call = row.form.same(formNew)
        ? create(link.tree, target, operands.inputs)
        : invoke(link.tree, target, operands.inputs);
    return guarded(link, types, result, call);
}

// The constructor of a class of plain data. An optional field begins empty.
function made(link: mut<Link>, types: Closed, id: ExternalId): Routine {
    const shape = types.layout.shapes.object(types.program.external(id).signature.result);
    let parameters = new IdList<Binding>();
    let fields = new IdList<FieldValue>();
    for (let position: uint32 = 0; position < shape.fields.count; position += 1) {
        const name = types.program.field(types.program.at(shape.fields, position)).name;
        if (fieldOf(link, shape, name).optional) {
            const empty = nothing(link.tree);
            fields.append(link.tree.fields.add(new FieldValue(name, empty)));
            continue;
        }
        const binding = link.tree.bindings.add(new Binding(name, null));
        parameters.append(binding);
        const value = reference(link.tree, binding);
        fields.append(link.tree.fields.add(new FieldValue(name, value)));
    }
    const result = object(link.tree, fields);
    const body = returning(link.tree, result);
    const run = link.tree.bindings.run(parameters);
    return new Routine(run, body);
}

function fieldOf(link: Link, shape: ObjectShape, name: string): FieldLink {
    const row = link.links.functions.object(shape.external());
    for (let position = row.first; position < row.last; position += 1) {
        const field = link.links.functions.field(position);
        if (field.name === name) {
            return field;
        }
    }
    throw new Error("A field of plain data without a link");
}

function typeOf(types: Closed, shape: ObjectShape, name: string): TypeId {
    for (let position: uint32 = 0; position < shape.fields.count; position += 1) {
        const field = types.program.field(types.program.at(shape.fields, position));
        if (field.name === name) {
            return field.type;
        }
    }
    throw new Error("A link for a field that plain data does not have");
}

// The value of a field for the library, or its fixed value.
function fieldValue(
    link: mut<Link>,
    types: Closed,
    shape: ObjectShape,
    field: FieldLink,
    value: ExpressionId,
): ExpressionId {
    const fixed = field.fixed;
    if (fixed !== null) {
        return link.tree.addExpression(fixed);
    }
    const own = member(link.tree, value, field.name);
    const type = typeOf(types, shape, field.name);
    const payload = field.optional ? present(types.program, type) : type;
    const way = new Passage(link.links.functions.first(field.owner), payload, false);
    return converted(link, types, way, own);
}

// if (value.recursive !== null) made.recursive = value.recursive;
function whenPresent(
    link: mut<Link>,
    field: FieldLink,
    value: ExpressionId,
    target: ExpressionId,
    given: ExpressionId,
): Statement {
    const own = member(link.tree, value, field.name);
    const none = nothing(link.tree);
    const test = binary(link.tree, operatorNotEqual, own, none);
    const place = member(link.tree, target, field.name);
    const write = link.tree.addExpression(new Assign(place, given));
    let statements = new IdList<Statement>();
    statements.append(link.tree.addStatement(new Evaluate(write)));
    const block = link.tree.block(statements);
    return new If(test, block, null);
}

// The function that makes an object for a library from plain data.
export function writeObject(link: mut<Link>, types: Closed, type: TypeId): void {
    const shape = types.layout.shapes.object(type);
    const row = link.links.functions.object(shape.external());
    const input = link.tree.bindings.add(new Binding("value", 1));
    const value = reference(link.tree, input);
    const name = link.tree.bindings.add(new Binding("made", 1));
    const target = reference(link.tree, name);
    let fields = new IdList<FieldValue>();
    let later = new IdList<Statement>();
    for (let position = row.first; position < row.last; position += 1) {
        const field = link.links.functions.field(position);
        const given = fieldValue(link, types, shape, field, value);
        if (field.optional) {
            const write = whenPresent(link, field, value, target, given);
            later.append(link.tree.addStatement(write));
        } else {
            fields.append(link.tree.fields.add(new FieldValue(field.name, given)));
        }
    }
    const start = object(link.tree, fields);
    let statements = new IdList<Statement>();
    statements.append(link.tree.addStatement(new Constant(name, start)));
    for (let position: uint32 = 0; position < later.count(); position += 1) {
        statements.append(later.at(position));
    }
    statements.append(link.tree.addStatement(new Return(target)));
    const body = link.tree.block(statements);
    let parameters = new IdList<Binding>();
    parameters.append(input);
    const run = link.tree.bindings.run(parameters);
    const binding = link.object(type);
    link.item(new FunctionItem(binding, plainRoutine, new Routine(run, body)));
}

// function give(value) { return { path: value.path, content: viewOf(value.content.data, 0, value.content.count) }; }
export function writeRecord(link: mut<Link>, types: Closed, type: TypeId, taking: boolean): void {
    const shape = types.layout.shapes.object(type);
    const input = link.tree.bindings.add(new Binding("value", 1));
    const value = reference(link.tree, input);
    let fields = new IdList<FieldValue>();
    for (let position: uint32 = 0; position < shape.fields.count; position += 1) {
        const field = types.program.field(types.program.at(shape.fields, position));
        const own = member(link.tree, value, field.name);
        const way = nativeWay(link, field.type, taking);
        const next = converted(link, types, way, own);
        fields.append(link.tree.fields.add(new FieldValue(field.name, next)));
    }
    const result = object(link.tree, fields);
    const body = returning(link.tree, result);
    let parameters = new IdList<Binding>();
    parameters.append(input);
    const run = link.tree.bindings.run(parameters);
    const binding = link.record(type, taking);
    link.item(new FunctionItem(binding, plainRoutine, new Routine(run, body)));
}

// The callable form hands its stop right to the caller, including indirect calls.
function startBackground(link: mut<Link>, types: Closed, id: ExternalId): Routine {
    let parameters = new IdList<Binding>();
    let inputs = new IdList<Expression>();
    inputs.append(parameter(link, parameters, types.program.external(id).parameterName(0), "task"));
    inputs.append(nothing(link.tree));
    inputs.append(link.driverFunction(types.program, types.layout.selection.facts.driver.frame));
    inputs.append(parameter(link, parameters, null, "executor"));
    inputs.append(link.tree.addExpression(new TruthLiteral(true)));
    const result = link.invoke(runtimeBackground, inputs);
    const body = returning(link.tree, result);
    const run = link.tree.bindings.run(parameters);
    return new Routine(run, body);
}

// The package owns registration. Both overloads take the caller executor last.
function subscription(link: mut<Link>, types: Closed, id: ExternalId): Routine {
    const external = types.program.external(id);
    const count = external.signature.inputs.count;
    if (count !== 2 && count !== 3) {
        throw new Error("Invalid task.suspend signature");
    }
    let parameters = new IdList<Binding>();
    let inputs = new IdList<Expression>();
    inputs.append(parameter(link, parameters, external.parameterName(0), "start"));
    inputs.append(parameter(link, parameters, external.parameterName(1), "cancel"));
    inputs.append(
        count === 3 ? parameter(link, parameters, external.parameterName(2), "question") : nothing(link.tree),
    );
    inputs.append(link.driverFunction(types.program, types.layout.selection.facts.driver.install));
    inputs.append(parameter(link, parameters, null, "executor"));
    const result = link.invoke(runtimeSuspend, inputs);
    const body = returning(link.tree, result);
    return new Routine(link.tree.bindings.run(parameters), body);
}

// Supply the result shape here so a function value and a direct call
// have the same arity and allocate fresh storage on every use.
function allocate(link: mut<Link>, types: Closed, id: ExternalId, key: RuntimeRole): Routine {
    const external = types.program.external(id);
    const shape = types.layout.shapes.at(external.signature.result);
    let parameters = new IdList<Binding>();
    let value: ExpressionId;
    if (is<ListShape>(shape)) {
        const count = parameter(link, parameters, external.parameterName(0), "count");
        value = emptyList(link, shape, count);
    } else {
        if (!is<ArrayShape>(shape)) {
            throw new Error("Expected a fixed array result");
        }
        value = emptyArray(link.tree, shape);
        if (roleSimdLoad.same(key) || roleSimdGather.same(key)) {
            let inputs = new IdList<Expression>();
            inputs.append(value);
            inputs.append(parameter(link, parameters, external.parameterName(0), "source"));
            inputs.append(parameter(link, parameters, external.parameterName(1), "index"));
            value = link.invoke(roleSimdLoad.same(key) ? runtimeLoadLanes : runtimeGatherLanes, inputs);
        }
    }
    const body = returning(link.tree, value);
    const run = link.tree.bindings.run(parameters);
    return new Routine(run, external.rules.effects.mayFail ? protect(link, body) : body);
}

// The function of this module for a function without a body.
export function writeLibrary(link: mut<Link>, types: Closed, id: ExternalId): void {
    const key = types.program.external(id).rules.effects.runtime;
    let routine: Routine;
    if (key !== null && roleTaskSuspend.same(key)) {
        routine = subscription(link, types, id);
    } else if (key !== null) {
        routine = roleTaskBackground.same(key) ? startBackground(link, types, id) : allocate(link, types, id, key);
    } else {
        const row = link.links.functions.at(id);
        const executor = types.layout.selection.facts.needsExecutorExternal(id)
            ? link.tree.bindings.add(new Binding("executor", 1))
            : null;
        const context = new Closed(types.program, types.layout, executor);
        if (row.form.native) {
            routine = passed(link, context, id, row);
        } else if (row.form.same(formMake)) {
            routine = made(link, types, id);
        } else {
            routine = carried(link, context, id, row);
        }
    }
    const binding = link.external(types.program, id, false);
    link.item(new FunctionItem(binding, plainRoutine, routine));
}
