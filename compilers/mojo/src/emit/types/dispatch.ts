import { firstWorker, workerName } from "../adapters/publication.js";
import { driven, pollCall } from "../adapters/mixed.js";
import { answerKey, deliver, delivery } from "../adapters/subscription.js";
import type { ExecutorPlan } from "@program/targets/selection/executor";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type {
    ClosureId,
    ClosureKey,
    DeliveryId,
    DeliveryKey,
    ExternalId,
    ExternalKey,
    InstanceId,
    InstanceKey,
} from "@core/storage/key";
import type { CallSignature } from "@core/storage/signature";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { kindNever, kindSlice, kindVoid } from "@types/domains/domains";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { plainType } from "../../layout/shape.js";
import { ArchiveLink, type Edge, RuntimeLink } from "../../selection/links.js";
import { memberName, releaseName } from "../../layout/view.js";
import { concat } from "../../platform/format.js";
import {
    runtimeFailure,
    runtimeKnown,
    runtimeKnownview,
    runtimeNoobject,
    runtimeTakeobject,
    runtimeUnreached,
} from "../../runtime/catalog.js";
import type { Callable } from "../../selection/callables.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, receiver } from "../../tree/expression.js";
import { intrinsicNever, intrinsicNoneType, intrinsicUInt32, intrinsicUInt64 } from "../../tree/intrinsic.js";
import {
    copyBits,
    copyNever,
    copySilent,
    Method,
    StructField,
    StructEnd,
    StructForm,
    StructItem,
} from "../../tree/item.js";
import { operatorEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import { Parameter, type Convention, conventionEnd, conventionRead, Outcome, type Type } from "../../tree/type.js";
import { applied, applied2 } from "../adapters/apply.js";
import { ending, structForm } from "../releases/ending.js";
import {
    callbackAction,
    callbackReceiver,
    type CallbackTable,
    nativeCode,
    nativeEnd,
    nativeReceiver,
    nativeRecord,
} from "./callbacks.js";
import { endObject, environmentType, objectName } from "./environment.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke,
    invoke0,
    invoke1,
    invoke2,
    invoke3,
    load,
    member,
    reference,
    take,
    text,
    truth,
    typeValue,
} from "../frame/expression.js";
import { stopBackground } from "../adapters/background.js";
import { caught, foreignCall } from "../adapters/foreign.js";
import { heldRead, holding } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { receiverFields, readSubject } from "./receiver.js";
import { changesLoans, inputForm, loopParameter, pointerTo, resultType, valueType } from "./typing.js";

export const codeName = "code";
// Beside the first element of a slice.
const countName = "count";

// A slot has a contract even when the output has no dispatch destination.
export function requirement(link: Link, type: TypeId, position: uint32): CallSignature {
    return link.program.requirement(link.program.requirementAt(type, position)).signature;
}

// What a call gives: a value, nothing, or it never comes back.
class GivenResult implements ImplicitlyCopyable {
    private readonly number: uint32;

    constructor(number: uint32) {
        this.number = number;
    }

    same(other: GivenResult): boolean {
        return this.number === other.number;
    }
}

const givesValue = new GivenResult(0);
const givesNothing = new GivenResult(1);
const givesNever = new GivenResult(2);

// One function with a branch for each number. It has the inputs that the program gives, without the object.
class Dispatch {
    link: mut<Link>;
    private parameters: IdList<Parameter>;
    private names: IdList<Binding>;
    // By input: one if it is moved on.
    private owned: Uint32Vector;
    loop: ExpressionId | null;
    private statements: IdList<Statement>;

    constructor(link: mut<Link>) {
        this.link = link;
        this.parameters = new IdList<Parameter>();
        this.names = new IdList<Binding>();
        this.owned = new Uint32Vector(0xffff_ffff);
        this.loop = null;
        this.statements = new IdList<Statement>();
    }

    takesLoop(this: mut<Dispatch>): void {
        this.loop = loopParameter(this.link, this.parameters);
    }

    takes(this: mut<Dispatch>, type: TypeId, content: PassingMode): void {
        const binding = this.link.tree.bindings.add(new Binding(null));
        const form = inputForm(this.link, type, content);
        this.parameters.append(this.link.tree.parameters.add(new Parameter(form.convention, binding, form.type)));
        this.names.append(binding);
        this.owned.append(content.owned() && !plainType(this.link.program, type) ? 1 : 0);
    }

    // The inputs of the function, for one that takes this many of them.
    passes(this: mut<Dispatch>, inputs: mut<IdList<Expression>>, count: uint32): void {
        for (let position: uint32 = 0; position < count && position < this.names.count(); position += 1) {
            const name = reference(this.link.tree, this.names.at(position));
            inputs.append(this.owned.at(position) === 0 ? name : take(this.link.tree, name));
        }
    }

    // self.code or self.object
    part(this: mut<Dispatch>, name: string): ExpressionId {
        const self = this.link.tree.expressions.add(receiver);
        return member(this.link.tree, self, name);
    }

    // if self.code == 2: …
    branch(this: mut<Dispatch>, number: uint32, tested: boolean, inside: IdList<Statement>): void {
        if (!tested) {
            for (let position: uint32 = 0; position < inside.count(); position += 1) {
                this.statements.append(inside.at(position));
            }
            return;
        }
        const code = this.part(codeName);
        const wanted = integer(this.link.tree, number);
        const test = binary(this.link.tree, operatorEqual, code, wanted);
        const yes = this.link.tree.block(inside);
        this.statements.append(this.link.tree.addStatement(new If(test, yes, null)));
    }

    // One call, and the end of the function.
    calls(this: mut<Dispatch>, row: Callable, last: boolean, value: ExpressionId, gives: GivenResult): void {
        const target = row.target;
        let inside = new IdList<Statement>();
        inside.append(
            this.link.tree.addStatement(gives.same(givesValue) ? new Return(value) : new Evaluate(value, true)),
        );
        if (is<Id<ExternalKey>>(target) && this.link.names.functions.translates(target)) {
            const place = foreignPlace(this.link, target);
            const statement = caught(this.link, move(inside), place);
            inside = new IdList<Statement>();
            inside.append(this.link.tree.addStatement(statement));
        }
        if (gives.same(givesNothing) && !last) {
            inside.append(this.link.tree.addStatement(new Return(null)));
        }
        this.branch(row.number, !last, inside);
    }

    // The entry suppliers have no captured object. They share the type with
    // program suppliers and may also share it with ordinary native callbacks.
    driver(this: mut<Dispatch>, type: TypeId): void {
        const entry = this.link.names.driver;
        const background = this.link.names.functions.background;
        if (background !== null && type.same(background)) {
            const owner = this.loop;
            if (owner === null) {
                throw new Error("A background stop needs its owner loop");
            }
            const ticket = this.part(answerKey);
            let stop = new IdList<Statement>();
            stopBackground(this.link, owner, ticket, stop);
            const supplier = stopNumber(this.link, type);
            this.branch(supplier, true, stop);
        }
        if (delivery(this.link, type)) {
            const owner = this.loop;
            if (owner === null) {
                throw new Error("A delivery needs the owning loop");
            }
            const answer = this.part(answerKey);
            let values = new IdList<Expression>();
            this.passes(values, 1);
            let steps = new IdList<Statement>();
            deliver(this.link, owner, answer, values.at(0), steps);
            steps.append(this.link.tree.addStatement(new Return(null)));
            const supplier = driverNumber(this.link, type);
            this.branch(supplier, true, steps);
            return;
        }
        const plan: borrow<ExecutorPlan | null> = this.link.names.executor;
        if (entry === null || plan === null) {
            return;
        }
        if (!type.same(plan.resumeType) && !type.same(plan.endType)) {
            return;
        }
        const number = driverNumber(this.link, type);
        const loop = this.loop;
        if (loop === null) {
            throw new Error("The executor callback requires its owning loop");
        }
        let body = new IdList<Statement>();
        const end = type.same(plan.endType);
        if (entry.synchronous && !end) {
            const binding = this.link.instance(entry.main);
            const callee = reference(this.link.tree, binding);
            const call = this.link.layout.looped(entry.main.position)
                ? invoke1(this.link.tree, callee, loop)
                : invoke0(this.link.tree, callee);
            body.append(this.link.tree.addStatement(new Evaluate(call, true)));
            const yes = truth(this.link.tree, true);
            body.append(this.link.tree.addStatement(new Return(yes)));
        } else if (!end || entry.waiting) {
            const binding = this.link.entryResume(entry.main, entry.resume);
            const callee = reference(this.link.tree, binding);
            const closing = truth(this.link.tree, end);
            const step = entry.waiting
                ? invoke2(this.link.tree, callee, loop, closing)
                : invoke1(this.link.tree, callee, loop);
            if (end) {
                body.append(this.link.tree.addStatement(new Evaluate(step, false)));
            } else {
                body.append(this.link.tree.addStatement(new Return(step)));
            }
        }
        if (end) {
            body.append(this.link.tree.addStatement(new Return(null)));
        }
        this.branch(number, true, body);
        if (!this.link.names.functions.mixed) {
            return;
        }
        const key = this.part(answerKey);
        const name = this.link.common("drive_background");
        const callee = reference(this.link.tree, name);
        const closing = truth(this.link.tree, end);
        const call = invoke3(this.link.tree, callee, loop, key, closing);
        this.coroutine(number + 2, call, end);
        for (let i: uint32 = 0; i < this.link.names.frames.count(); i += 1) {
            if (!driven(this.link, i)) {
                continue;
            }
            const step = pollCall(this.link, loop, i, key, end, false);
            this.coroutine(number + 3 + i, step, end);
        }
        for (let i: uint32 = 0; i < this.link.names.functions.workers.count(); i += 1) {
            if (!firstWorker(this.link, i)) {
                continue;
            }
            const result = this.link.names.functions.workers.at(i);
            const worker = this.link.common(workerName(result));
            const target = reference(this.link.tree, worker);
            const poll = invoke3(this.link.tree, target, loop, key, closing);
            const code = number + 3 + this.link.names.frames.count() + i;
            this.coroutine(code, poll, end);
        }
    }

    coroutine(this: mut<Dispatch>, number: uint32, step: ExpressionId, end: boolean): void {
        if (number === nativeCode) {
            throw new Error("No supplier number remains for a coroutine");
        }
        let body = new IdList<Statement>();
        if (end) {
            body.append(this.link.tree.addStatement(new Evaluate(step, false)));
            body.append(this.link.tree.addStatement(new Return(null)));
        } else {
            body.append(this.link.tree.addStatement(new Return(step)));
        }
        this.branch(number, true, body);
    }

    // Local numbers have been tested. The remaining supplier entered from a native client.
    incoming(this: mut<Dispatch>, type: TypeId, name: string, consume: boolean, gives: GivenResult): void {
        const object = this.part(objectName);
        const record = nativeReceiver(this.link, type, object, consume, this.statements);
        let inputs = new IdList<Expression>();
        inputs.append(member(this.link.tree, record, "context"));
        const loop = this.loop;
        if (loop !== null) {
            inputs.append(loop);
        }
        const count = this.names.count();
        this.passes(inputs, count);
        const entry = member(this.link.tree, record, name);
        const call = invoke(this.link.tree, entry, inputs);
        this.forward(call, gives);
    }

    // For a type without a function in the output: there is no value to call.
    nothing(this: mut<Dispatch>): void {
        const unreached = this.link.runtime(runtimeUnreached);
        const callee = reference(this.link.tree, unreached);
        const call = invoke0(this.link.tree, callee);
        this.statements.append(this.link.tree.addStatement(new Evaluate(call, true)));
    }

    action(this: mut<Dispatch>, field: StructField): ExpressionId {
        const loop = this.loop;
        if (loop === null) {
            throw new Error("Expected the loop of a native callback");
        }
        return callbackAction(this.link, loop, field, this.statements);
    }

    // The public method of a native callback delegates to its ordinary method.
    forward(this: mut<Dispatch>, value: ExpressionId, gives: GivenResult): void {
        const row: Statement = gives.same(givesValue) ? new Return(value) : new Evaluate(value, true);
        this.statements.append(this.link.tree.addStatement(row));
    }

    // The function, with what follows if no branch was taken.
    finish(this: mut<Dispatch>, name: string, self: Convention, result: Id<Type> | null, throws: boolean): Method {
        const error = throws ? this.link.runtimeType(runtimeFailure) : null;
        const parameters = this.link.tree.parameters.run(this.parameters);
        const body = this.link.tree.block(this.statements);
        return new Method(name, self, null, new Routine(parameters, new Outcome(result, error), body, false, null));
    }
}

// Where a call through a value is said to be: the name of the function, because the value does not know who calls it.
function foreignPlace(link: mut<Link>, id: ExternalId): ExpressionId {
    const row = link.names.functions.binding(id);
    if (is<RuntimeLink>(row)) {
        return text(link.tree, row.role);
    }
    if (is<ArchiveLink>(row)) {
        return text(link.tree, row.symbol);
    }
    return text(link.tree, concat(concat(row.module, "."), row.name));
}

function giveLoop(dispatch: Dispatch, inputs: mut<IdList<Expression>>, looped: boolean): void {
    if (!looped) {
        return;
    }
    const loop = dispatch.loop;
    if (loop === null) {
        throw new Error("A function that needs the loop behind a type without it");
    }
    inputs.append(loop);
}

// Null for a function that gives nothing.
function givenType(link: mut<Link>, type: TypeId, owned: boolean, change: boolean): Id<Type> | null {
    if (link.program.types.kind(type).same(kindNever)) {
        return link.plain(intrinsicNever);
    }
    return resultType(link, type, owned, change);
}

function resultOf(link: Link, type: TypeId): GivenResult {
    const kind = link.program.types.kind(type);
    return kind.same(kindNever) ? givesNever : kind.same(kindVoid) ? givesNothing : givesValue;
}

// def call(self, …) raises Failure -> R
function calling(link: mut<Link>, type: TypeId): Method {
    const access = link.program.types.resultBinding(type).access;
    const given = link.program.types.resultType(type);
    const owned = access.value();
    const change = access.mutable();
    const result = givenType(link, given, owned, change);
    const gives = resultOf(link, given);
    const inputs = link.program.types.parameterCount(type);
    const incoming = link.layout.outside.gives(type);
    const rows = link.names.callables.called(link.program, type, link.names.variants);
    let dispatch = new Dispatch(link);
    if (dispatch.link.layout.valueLooped(type)) {
        dispatch.takesLoop();
    }
    for (let position: uint32 = 0; position < inputs; position += 1) {
        const input = dispatch.link.program.types.parameterType(type, position);
        const access = dispatch.link.program.types.parameterAccess(type, position);
        dispatch.takes(input, access);
    }
    for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
        const row = rowAt(rows, position);
        const target = row.target;
        let inputs = new IdList<Expression>();
        let callee: Id<Binding> | null = null;
        if (is<Id<ClosureKey>>(target)) {
            const program: borrow<Program> = dispatch.link.program;
            const captures = program.closure(target).code.body.captures.count;
            const count = program.closure(target).code.body.inputs.count;
            if (captures !== 0) {
                const object = dispatch.part(objectName);
                const form = environmentType(dispatch.link, target);
                inputs.append(applied(dispatch.link, runtimeKnown, form, object));
            }
            giveLoop(dispatch, inputs, dispatch.link.layout.looped(dispatch.link.layout.bodies.closure(target)));
            dispatch.passes(inputs, count);
            callee = dispatch.link.closure(target);
        } else if (is<Id<InstanceKey>>(target)) {
            giveLoop(dispatch, inputs, dispatch.link.layout.looped(dispatch.link.layout.bodies.instance(target)));
            const count = dispatch.link.program.instance(target).signature.inputs.count;
            dispatch.passes(inputs, count);
            callee = dispatch.link.instance(target);
        } else if (is<Id<ExternalKey>>(target)) {
            const count = dispatch.link.program.external(target).signature.inputs.count;
            dispatch.passes(inputs, count);
            const place = foreignPlace(dispatch.link, target);
            const value = foreignCall(dispatch.link, dispatch.loop, target, inputs, place);
            dispatch.calls(row, !incoming && position + 1 === rowCount(rows), value, gives);
            continue;
        }
        if (callee === null) {
            throw new Error("Expected a function");
        }
        const name = reference(dispatch.link.tree, callee);
        const value = invoke(dispatch.link.tree, name, inputs);
        dispatch.calls(row, !incoming && position + 1 === rowCount(rows), value, gives);
    }
    if (incoming) {
        dispatch.driver(type);
        dispatch.incoming(type, "call", false, gives);
    } else if (rowCount(rows) === 0) {
        dispatch.nothing();
    }
    return dispatch.finish("call", conventionRead, result, true);
}

// The object of an interface value as the receiver of a function.
function received(dispatch: mut<Dispatch>, concrete: TypeId, owned: boolean): ExpressionId {
    const object = dispatch.part(objectName);
    if (dispatch.link.program.types.kind(concrete).same(kindSlice)) {
        const element = dispatch.link.program.types.argument(concrete, 0);
        const inside = valueType(dispatch.link, element);
        const count = dispatch.part(countName);
        return applied2(dispatch.link, runtimeKnownview, inside, object, count);
    }
    const form = valueType(dispatch.link, concrete);
    const place = applied(dispatch.link, owned ? runtimeTakeobject : runtimeKnown, form, object);
    if (owned) {
        return place;
    }
    const value = load(dispatch.link.tree, place, true);
    return dispatch.link.layout.loans.cell(concrete) ? holding(dispatch.link, value, heldRead) : value;
}

// def call_0(self, …) raises Failure -> R
function requiring(link: mut<Link>, type: TypeId, position: uint32, signature: CallSignature): Method {
    const result = givenType(link, signature.result, signature.content.owned(), signature.content.mutable());
    const gives = resultOf(link, signature.result);
    const incoming = link.layout.outside.gives(type);
    const rows = link.names.callables.of(type);
    let dispatch = new Dispatch(link);
    if (dispatch.link.layout.requirementLooped(dispatch.link.program, type, position)) {
        dispatch.takesLoop();
    }
    for (let input: uint32 = 1; input < signature.inputs.count; input += 1) {
        const row = dispatch.link.program.input(dispatch.link.program.at(signature.inputs, input));
        const form = row.type;
        const content = row.content;
        dispatch.takes(form, content);
    }
    for (let index: uint32 = 0; index < rowCount(rows); index += 1) {
        const row = rowAt(rows, index);
        const target = row.target;
        if (!is<Id<DeliveryKey>>(target)) {
            throw new Error("Expected a class behind an interface");
        }
        const delivery = dispatch.link.program.delivery(target);
        const id = dispatch.link.program.at(delivery.functions, position);
        const own = dispatch.link.program.instance(id).signature;
        const first = dispatch.link.program.input(dispatch.link.program.at(own.inputs, 0));
        let inputs = new IdList<Expression>();
        giveLoop(dispatch, inputs, dispatch.link.layout.looped(dispatch.link.layout.bodies.instance(id)));
        const taken = first.content.owned();
        const concrete = delivery.concrete;
        const count = dispatch.link.names.callables.receivers(type);
        inputs.append(
            count === 0 ? received(dispatch, concrete, taken) : readSubject(dispatch.link, count, row.number, concrete),
        );
        dispatch.passes(inputs, own.inputs.count - 1);
        const callee = dispatch.link.instance(id);
        const name = reference(dispatch.link.tree, callee);
        const value = invoke(dispatch.link.tree, name, inputs);
        dispatch.calls(row, !incoming && index + 1 === rowCount(rows), value, gives);
    }
    if (incoming) {
        const first = dispatch.link.program.at(signature.inputs, 0);
        const consume = dispatch.link.program.input(first).content.owned();
        dispatch.incoming(type, memberName(position), consume, gives);
    }
    return dispatch.finish(memberName(position), conventionRead, result, true);
}

// The end of an environment or of an object in its block, or null if there is no block.
function endOf(dispatch: mut<Dispatch>, target: ClosureId | InstanceId | DeliveryId | ExternalId): Statement | null {
    if (is<Id<ClosureKey>>(target)) {
        if (!dispatch.link.layout.environments.block(target)) {
            return null;
        }
        const object = dispatch.part(objectName);
        const loop = dispatch.loop;
        return endObject(dispatch.link, target, object, loop, false);
    }
    if (!is<Id<DeliveryKey>>(target) || !dispatch.link.names.callables.owns(target)) {
        return null;
    }
    const concrete = dispatch.link.program.delivery(target).concrete;
    const value = received(dispatch, concrete, true);
    return ending(dispatch.link, concrete, value, dispatch.loop);
}

// def release(deinit self): the end of what the value owns.
function releasing(link: mut<Link>, type: TypeId): Method {
    const throws = link.layout.releasing.throws(type);
    const rows = link.names.callables.of(type);
    let dispatch = new Dispatch(link);
    if (dispatch.link.layout.releaseLooped(type)) {
        dispatch.takesLoop();
    }
    for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
        const row = rowAt(rows, position);
        const statement = endOf(dispatch, row.target);
        if (statement === null) {
            continue;
        }
        let inside = new IdList<Statement>();
        inside.append(dispatch.link.tree.addStatement(statement));
        dispatch.branch(row.number, true, inside);
    }
    if (dispatch.link.layout.outside.gives(type)) {
        let inside = new IdList<Statement>();
        const object = dispatch.part(objectName);
        nativeEnd(dispatch.link, type, object, dispatch.loop, inside);
        dispatch.branch(nativeCode, true, inside);
    }
    return dispatch.finish(releaseName, conventionEnd, null, throws);
}

// The trait boundary always has the loop and the typed error. The internal call keeps its own signature.
function callbackMethod(link: mut<Link>, type: TypeId, field: StructField): Method {
    const access = link.program.types.resultBinding(type).access;
    const given = link.program.types.resultType(type);
    const result = givenType(link, given, access.value(), access.mutable());
    const gives = resultOf(link, given);
    const count = link.program.types.parameterCount(type);
    let dispatch = new Dispatch(link);
    dispatch.takesLoop();
    for (let i: uint32 = 0; i < count; i += 1) {
        const input = dispatch.link.program.types.parameterType(type, i);
        const access = dispatch.link.program.types.parameterAccess(type, i);
        dispatch.takes(input, access);
    }
    let inputs = new IdList<Expression>();
    const fn = dispatch.part("f");
    inputs.append(callbackReceiver(dispatch.link, type, fn));
    giveLoop(dispatch, inputs, dispatch.link.layout.valueLooped(type));
    dispatch.passes(inputs, count);
    const callee = dispatch.action(field);
    const value = invoke(dispatch.link.tree, callee, inputs);
    dispatch.forward(value, gives);
    return dispatch.finish("invoke", conventionRead, result, true);
}

function callbackEnd(link: mut<Link>, type: TypeId, field: StructField | null): Method {
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    let statements = new IdList<Statement>();
    if (field !== null) {
        const callee = callbackAction(link, loop, field, statements);
        const self = link.tree.expressions.add(receiver);
        const value = member(link.tree, self, "f");
        let given = new IdList<Expression>();
        given.append(callbackReceiver(link, type, value));
        if (link.layout.releaseLooped(type)) {
            given.append(loop);
        }
        const call = invoke(link.tree, callee, given);
        statements.append(link.tree.addStatement(new Evaluate(call, true)));
    }
    const body = link.tree.block(statements);
    const parameters = link.tree.parameters.run(inputs);
    const failure = link.runtimeType(runtimeFailure);
    return new Method(
        "end",
        conventionEnd,
        null,
        new Routine(parameters, new Outcome(null, failure), body, false, null),
    );
}

// Only the argument of a native call carries the trait and the obligation to end it.
function writeEdge(link: mut<Link>, type: TypeId, edge: Edge, action: StructField, release: StructField | null): void {
    const binding = link.common(edge.name);
    const trait = link.library(edge.trait.module, edge.trait.name);
    const end = edge.owned ? new StructEnd(null, null) : null;
    const form = new StructForm(true, changesLoans(link, type), copyNever, end, trait);
    let fields = new IdList<StructField>();
    link.inside = true;
    const value = valueType(link, type);
    link.inside = false;
    fields.append(link.tree.fields.add(new StructField("f", value)));
    let methods = new IdList<Method>();
    const call = callbackMethod(link, type, action);
    methods.append(link.tree.methods.add(call));
    const finish = callbackEnd(link, type, edge.owned ? release : null);
    methods.append(link.tree.methods.add(finish));
    const all = link.tree.fields.run(fields);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, all, functions, null));
}

// §35.1. A closed set of empty alternatives only needs its number.
function dispatchFields(
    link: mut<Link>,
    type: TypeId,
    fields: mut<IdList<StructField>>,
    receivers: uint32,
    callable: boolean,
): void {
    if (receivers !== 0) {
        receiverFields(link, type, fields, codeName);
    } else {
        const code = link.plain(intrinsicUInt32);
        fields.append(link.tree.fields.add(new StructField(codeName, code)));
        if (callable && !link.layout.functionObject(type)) {
            return;
        }
        link.inside = true;
        const nothing = link.plain(intrinsicNoneType);
        const pointer = pointerTo(link, nothing, false);
        link.inside = false;
        fields.append(link.tree.fields.add(new StructField(objectName, pointer)));
        if (keyed(link, type)) {
            const key = link.plain(intrinsicUInt64);
            fields.append(link.tree.fields.add(new StructField(answerKey, key)));
        }
        if (link.layout.views.counts(type)) {
            fields.append(link.tree.fields.add(new StructField(countName, code)));
        }
    }
}

// The struct of a function type or of an interface: a number that says which function or class it is, and its object.
export function writeDispatch(link: mut<Link>, type: TypeId, table: mut<CallbackTable>): void {
    const seen = link.program.interfaceLayout(type);
    const count = seen === null ? null : seen.requirements.count;
    const binding = link.struct(type);
    let fields = new IdList<StructField>();
    const receivers = link.names.callables.receivers(type);
    dispatchFields(link, type, fields, receivers, count === null);
    let methods = new IdList<Method>();
    if (count === null) {
        const method = calling(link, type);
        methods.append(link.tree.methods.add(method));
    } else if (link.layout.outside.gives(type) || rowCount(link.names.callables.of(type)) !== 0) {
        for (let position: uint32 = 0; position < count; position += 1) {
            const signature = requirement(link, type, position);
            const method = requiring(link, type, position, signature);
            methods.append(link.tree.methods.add(method));
        }
    }
    if (link.layout.releasing.has(type)) {
        const method = releasing(link, type);
        methods.append(link.tree.methods.add(method));
    }
    if (link.layout.outside.gives(type)) {
        nativeRecord(link, type, methods);
    }
    // A read view owns no object. Mojo may discard the view itself after a call.
    const form =
        receivers === 0
            ? structForm(link, type, copyBits)
            : new StructForm(true, false, receivers > 1 ? copySilent : copyBits, null, null);
    const all = link.tree.fields.run(fields);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, all, functions, null));
    // All wrappers of this function type share the call and, for owners, its release.
    let action: StructField | null = null;
    let release: StructField | null = null;
    for (let i: uint32 = 0; i < rowCount(link.names.functions.edges); i += 1) {
        const candidate = link.names.functions.edge(i);
        if (candidate.type !== type.position) {
            continue;
        }
        const edge: Edge = candidate;
        if (action === null) {
            action = table.add(link, type, methods.at(0));
        }
        if (edge.owned && release === null && link.layout.releasing.has(type)) {
            release = table.add(link, type, methods.at(1));
        }
        writeEdge(link, type, edge, action, release);
    }
}

// Function_a1b2c3d4(1, object): the value of a function type or of an interface. If a slice can be behind it, a count follows.
export function valueOf(
    link: mut<Link>,
    type: TypeId,
    number: uint32,
    object: ExpressionId,
    count: ExpressionId | null,
): ExpressionId {
    const form = valueType(link, type);
    const callee = typeValue(link.tree, form);
    const code = integer(link.tree, number);
    if (keyed(link, type)) {
        const ordinary = integer(link.tree, 0);
        return invoke3(link.tree, callee, code, object, ordinary);
    }
    if (!link.layout.views.counts(type)) {
        return invoke2(link.tree, callee, code, object);
    }
    const zero = integer(link.tree, 0);
    return invoke3(link.tree, callee, code, object, count ?? zero);
}

function keyed(link: Link, type: TypeId): boolean {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    return (
        plan !== null &&
        link.names.functions.mixed &&
        (delivery(link, type) || type.same(plan.resumeType) || type.same(plan.endType))
    );
}

export function driverNumber(link: Link, type: TypeId): uint32 {
    const number = rowCount(link.names.callables.of(type));
    if (number === nativeCode) {
        throw new Error("No local number left for the executor callback");
    }
    return number;
}

function stopNumber(link: Link, type: TypeId): uint32 {
    const number = driverNumber(link, type) + 1;
    if (number === nativeCode) {
        throw new Error("No local number left for a background stop");
    }
    return number;
}

export function stopCallback(link: mut<Link>, type: TypeId, ticket: ExpressionId): ExpressionId {
    const number = stopNumber(link, type);
    return callbackWithKey(link, type, number, ticket);
}

export function driverFunction(link: mut<Link>, type: TypeId): ExpressionId {
    const number = driverNumber(link, type);
    return plainFunction(link, type, number);
}

// A function that has captured nothing.
export function plainFunction(link: mut<Link>, type: TypeId, number: uint32): ExpressionId {
    if (!link.layout.functionObject(type)) {
        const form = valueType(link, type);
        const callee = typeValue(link.tree, form);
        const code = integer(link.tree, number);
        return invoke1(link.tree, callee, code);
    }
    const binding = link.runtime(runtimeNoobject);
    const callee = reference(link.tree, binding);
    const nothing = invoke0(link.tree, callee);
    return valueOf(link, type, number, nothing, null);
}

export function deliveryFunction(link: mut<Link>, type: TypeId, key: ExpressionId): ExpressionId {
    const number = driverNumber(link, type);
    return callbackWithKey(link, type, number, key);
}

export function callbackWithKey(link: mut<Link>, type: TypeId, number: uint32, key: ExpressionId): ExpressionId {
    if (number === nativeCode) {
        throw new Error("No supplier number remains for a coroutine");
    }
    const form = valueType(link, type);
    const callee = typeValue(link.tree, form);
    const code = integer(link.tree, number);
    const binding = link.runtime(runtimeNoobject);
    const make = reference(link.tree, binding);
    const nothing = invoke0(link.tree, make);
    return invoke3(link.tree, callee, code, nothing, key);
}
