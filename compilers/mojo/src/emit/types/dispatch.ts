import { headerChanges, protocolChanges } from "../frame/origins.js";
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
import { Error, is, move } from "@platform/core";
import type { borrow, ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { kindNever, kindSlice, kindVoid } from "@types/domains/domains";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { applied, applied2, caught } from "../adapters/apply.js";
import { foreignCall } from "../adapters/foreign.js";
import { launchName } from "../adapters/worker.js";
import {
    binary,
    integer,
    invoke,
    invoke0,
    load,
    member,
    method0,
    method1,
    reference,
    take,
    text,
} from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import { heldRead, holding, rebound } from "../frame/held.js";
import type { Link } from "../frame/link.js";
import { closeEnd, ending, openEnd, passed, planned, structForm } from "../releases/ending.js";
import { movedOut } from "../slots/moved.js";
import { holdsExecutor, nativeCode, nativeEnd, nativeReceiver, nativeRecord } from "./callbacks.js";
import {
    captureCount,
    endObject,
    endsLooped,
    endsPlanned,
    endsThrowing,
    boxedEnvironment,
    objectName,
    keepsAddress,
    capturedArgument,
} from "./environment.js";
import { receiverConstructors, receiverFields, readSubject } from "./receiver.js";
import { loopInput, loopParameter } from "../frame/arguments.js";
import {
    changesLoans,
    inputForm,
    objectPointer,
    pointerTo,
    readsLoans,
    resultType,
    readFrom,
    valueType,
    closedInput,
} from "./typing.js";
import { plainType } from "../../layout/shape.js";
import { releaseName } from "../../layout/view.js";
import { concat } from "../../platform/format.js";
import {
    runtimeFailure,
    runtimeKnown,
    runtimeKnownview,
    runtimeTakeobject,
    runtimeUnreached,
} from "../../runtime/catalog.js";
import type { Callable } from "../../selection/callables.js";
import { ArchiveLink, RuntimeLink } from "../../selection/links.js";
import type { Edge } from "../../selection/links.js";
import { Binding, temporary } from "../../tree/binding.js";
import { receiver } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import {
    intrinsicNever,
    intrinsicNoneType,
    intrinsicRebindVar,
    intrinsicUInt32,
    intrinsicRebind,
} from "../../tree/intrinsic.js";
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
import { Assign, Evaluate, Handler, If, Protect, Raise, Return, Variable } from "../../tree/statement.js";
import type { Statement } from "../../tree/statement.js";
import {
    originRead,
    Parameter,
    conventionEnd,
    conventionOwn,
    conventionPlace,
    conventionRead,
    Outcome,
} from "../../tree/type.js";
import type { Convention, Type } from "../../tree/type.js";

export const codeName = "code";

// Beside the first element of a slice.
export const countName = "count";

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

// The entry of a function that is called once and that its native owner ends.
const keptName = "call_kept";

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

    takes(this: mut<Dispatch>, type: TypeId, content: PassingMode, token: boolean): void {
        const binding = this.link.tree.bindings.add(temporary("argument", 1));
        const form = inputForm(this.link, type, content);
        const mode = token ? conventionRead : form.convention;
        this.parameters.append(this.link.tree.parameters.add(new Parameter(mode, binding, form.type)));
        this.names.append(binding);
        this.owned.append(content.owned() && !plainType(this.link.program, type) ? 1 : 0);
    }

    // The inputs of the function, for one that takes this many of them.
    passes(this: mut<Dispatch>, inputs: mut<IdList<Expression>>, count: uint32, incoming: boolean): void {
        const first = this.parameters.count() - this.names.count();
        for (let position: uint32 = 0; position < count && position < this.names.count(); position += 1) {
            const name = reference(this.link.tree, this.names.at(position));
            const parameter = this.link.tree.parameters.at(this.parameters.at(first + position));
            if (incoming && parameter.convention.same(conventionPlace)) {
                inputs.append(holding(this.link, name, heldRead));
            } else {
                const value = this.owned.at(position) === 0 ? name : take(this.link.tree, name);
                inputs.append(incoming ? this.closed(parameter, value) : value);
            }
        }
    }

    // A native entry behind the value has one closed signature. The types differ only in their origins, which Mojo checks.
    private closed(this: mut<Dispatch>, parameter: Parameter, value: ExpressionId): ExpressionId {
        const type = closedInput(this.link, parameter.type);
        if (type.same(parameter.type)) {
            return value;
        }
        const owned = parameter.convention.same(conventionOwn);
        if (!owned && !parameter.convention.same(conventionRead)) {
            return value;
        }
        return rebound(this.link, owned ? intrinsicRebindVar : intrinsicRebind, type, value);
    }

    // self.code or self.object
    part(this: mut<Dispatch>, name: string): ExpressionId {
        const self = this.link.tree.addExpression(receiver);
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

    // Local numbers have been tested. The remaining supplier entered from a native client.
    // A function that is called once ends the record behind it after the call. An owned method ends it itself.
    incoming(
        this: mut<Dispatch>,
        type: TypeId,
        name: string,
        consume: boolean,
        ends: boolean,
        gives: GivenResult,
    ): void {
        const object = this.part(objectName);
        const record = nativeReceiver(this.link, type, object, consume, this.statements);
        let inputs = new IdList<Expression>();
        inputs.append(member(this.link.tree, record, "context"));
        const loop = this.loop;
        if (loop !== null) {
            inputs.append(loop);
        }
        const count = this.names.count();
        this.passes(inputs, count, true);
        const entry = member(this.link.tree, record, name);
        const call = invoke(this.link.tree, entry, inputs);
        if (!ends) {
            this.forward(call, gives);
            return;
        }
        let work = new IdList<Statement>();
        work.append(this.link.tree.addStatement(gives.same(givesValue) ? new Return(call) : new Evaluate(call, true)));
        let given = new IdList<Expression>();
        given.append(member(this.link.tree, record, "context"));
        if (loop !== null && this.link.layout.releaseLooped(type)) {
            given.append(loop);
        }
        const release = member(this.link.tree, record, releaseName);
        const end = invoke(this.link.tree, release, given);
        let last = new IdList<Statement>();
        last.append(this.link.tree.addStatement(new Evaluate(end, true)));
        const body = this.link.tree.block(work);
        const after = this.link.tree.block(last);
        this.statements.append(this.link.tree.addStatement(new Protect(body, null, after)));
    }

    // For a type without a function in the output: there is no value to call.
    nothing(this: mut<Dispatch>): void {
        const unreached = this.link.runtime(runtimeUnreached);
        const callee = reference(this.link.tree, unreached);
        const call = invoke0(this.link.tree, callee);
        this.statements.append(this.link.tree.addStatement(new Evaluate(call, true)));
    }

    // The checked program never gives this function to a thread without its own launch.
    unlaunched(this: mut<Dispatch>, row: Callable, last: boolean): void {
        const unreached = this.link.runtime(runtimeUnreached);
        const callee = reference(this.link.tree, unreached);
        const call = invoke0(this.link.tree, callee);
        let inside = new IdList<Statement>();
        inside.append(this.link.tree.addStatement(new Evaluate(call, true)));
        this.branch(row.number, !last, inside);
    }

    // The public method of a native callback delegates to its ordinary method.
    forward(this: mut<Dispatch>, value: ExpressionId, gives: GivenResult): void {
        const row: Statement = gives.same(givesValue) ? new Return(value) : new Evaluate(value, true);
        this.statements.append(this.link.tree.addStatement(row));
    }

    // The function, with what follows if no branch was taken.
    finish(this: mut<Dispatch>, name: string, self: Convention, result: Id<Type> | null, throws: boolean): Method {
        const error = throws ? (this.link.raises ?? this.link.runtimeType(runtimeFailure)) : null;
        const parameters = this.link.tree.parameters.run(this.parameters);
        const body = this.link.tree.block(this.statements);
        return new Method(name, self, null, new Routine(parameters, new Outcome(result, error), body, false, null));
    }
}

// Where a call through a value is said to be: the name of the function, because the value does not know who calls it.
function foreignPlace(link: mut<Link>, id: ExternalId): ExpressionId {
    const row = link.names.functions.binding(id);
    if (is<RuntimeLink>(row)) {
        return text(link.tree, row.role.key);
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

function demandsLoop(link: Link, target: ClosureId | InstanceId | DeliveryId | ExternalId): boolean {
    if (is<Id<ClosureKey>>(target)) {
        return link.layout.looped(link.layout.bodies.closure(target));
    }
    if (is<Id<InstanceKey>>(target)) {
        return link.layout.looped(link.layout.bodies.instance(target));
    }
    return is<Id<ExternalKey>>(target) && link.program.external(target).rules.effects.needsExecutor;
}

// The call of a value that it consumes: the environment leaves its block, and ends on every way out of the body.
//     var environment = takeobject[work_captures](self.object)
//     try: result = work(lendmut(environment)) except failure: environment^.release(); raise failure^
//     environment^.release()
//     return result
function consuming(
    dispatch: mut<Dispatch>,
    target: ClosureId,
    environment: Id<Binding>,
    call: ExpressionId,
    result: Id<Type> | null,
): IdList<Statement> {
    let inside = new IdList<Statement>();
    const form = boxedEnvironment(dispatch.link, target);
    const object = dispatch.part(objectName);
    const taken = applied(dispatch.link, runtimeTakeobject, form, object);
    inside.append(dispatch.link.tree.addStatement(new Variable(environment, form, taken)));
    if (!endsPlanned(dispatch.link, target)) {
        inside.append(dispatch.link.tree.addStatement(result === null ? new Evaluate(call, true) : new Return(call)));
        return move(inside);
    }
    let answer: ExpressionId | null = null;
    if (result !== null) {
        const name = dispatch.link.tree.bindings.add(new Binding("result"));
        inside.append(dispatch.link.tree.addStatement(new Variable(name, result, null)));
        answer = reference(dispatch.link.tree, name);
    }
    const work = dispatch.link.tree.addStatement(answer === null ? new Evaluate(call, true) : new Assign(answer, call));
    if (dispatch.link.layout.selected.facts.failures.body(dispatch.link.layout.bodies.closure(target))) {
        let attempt = new IdList<Statement>();
        attempt.append(work);
        const failure = dispatch.link.tree.bindings.add(new Binding("failure"));
        let caught = new IdList<Statement>();
        caught.append(endEnvironment(dispatch, target, environment));
        const reason = reference(dispatch.link.tree, failure);
        const passed = take(dispatch.link.tree, reason);
        caught.append(dispatch.link.tree.addStatement(new Raise(passed)));
        const body = dispatch.link.tree.block(attempt);
        const after = dispatch.link.tree.block(caught);
        const handler = new Handler(failure, after);
        inside.append(dispatch.link.tree.addStatement(new Protect(body, handler, null)));
    } else {
        inside.append(work);
    }
    inside.append(endEnvironment(dispatch, target, environment));
    if (answer !== null) {
        const type = dispatch.link.program.closure(target).signature.result;
        const given = plainType(dispatch.link.program, type) ? answer : take(dispatch.link.tree, answer);
        inside.append(dispatch.link.tree.addStatement(new Return(given)));
    }
    return move(inside);
}

function endEnvironment(dispatch: mut<Dispatch>, target: ClosureId, environment: Id<Binding>): Id<Statement> {
    const loop = dispatch.loop;
    const name = reference(dispatch.link.tree, environment);
    const owner = take(dispatch.link.tree, name);
    const end =
        loop === null || !endsLooped(dispatch.link, target)
            ? method0(dispatch.link.tree, owner, "release")
            : method1(dispatch.link.tree, owner, "release", loop);
    return dispatch.link.tree.addStatement(new Evaluate(end, true));
}

// The selected suppliers determine whether this call can raise.
// The entry of a function type. `call` consumes a function that is called once, `call_kept` leaves its environment to `release`.
function calling(link: mut<Link>, type: TypeId, name: string): Method {
    const launch = name === launchName;
    const consumes = name !== keptName && link.program.callableOnce(type);
    const access = link.program.types.resultBinding(type).access;
    const given = link.program.types.resultType(type);
    const owned = access.value();
    const change = access.mutable();
    const result = givenType(link, given, owned, change);
    const gives = resultOf(link, given);
    const inputs = link.program.types.parameterCount(type);
    const incoming = link.layout.outside.gives(type);
    const rows = link.names.callables.called(link.program, type, link.layout.selected.facts.kernels);
    let dispatch = new Dispatch(link);
    if (!launch && dispatch.link.layout.valueLooped(type)) {
        dispatch.takesLoop();
    }
    for (let position: uint32 = 0; position < inputs; position += 1) {
        const input = dispatch.link.program.types.parameterType(type, position);
        const access = dispatch.link.program.types.parameterAccess(type, position);
        dispatch.takes(input, access, false);
    }
    for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
        const row = rowAt(rows, position);
        const target = row.target;
        if (launch && demandsLoop(dispatch.link, target)) {
            dispatch.unlaunched(row, !incoming && position + 1 === rowCount(rows));
            continue;
        }
        let inputs = new IdList<Expression>();
        let callee: Id<Binding> | null = null;
        if (is<Id<ClosureKey>>(target)) {
            const program: borrow<Program> = dispatch.link.program;
            const closure = program.closure(target);
            const captures = captureCount(dispatch.link, target);
            const count = closure.signature.inputs.count;
            const consumed = captures !== 0 && consumes && !keepsAddress(dispatch.link, target);
            let environment: Id<Binding> | null = null;
            if (consumed) {
                environment = dispatch.link.tree.bindings.add(new Binding("environment"));
                const held = reference(dispatch.link.tree, environment);
                inputs.append(capturedArgument(dispatch.link, target, held));
            } else if (captures !== 0) {
                const object = dispatch.part(objectName);
                const form = boxedEnvironment(dispatch.link, target);
                const place = applied(dispatch.link, runtimeKnown, form, object);
                const captured = load(dispatch.link.tree, place, true);
                inputs.append(capturedArgument(dispatch.link, target, captured));
            }
            giveLoop(dispatch, inputs, dispatch.link.layout.looped(dispatch.link.layout.bodies.closure(target)));
            dispatch.passes(inputs, count, false);
            callee = dispatch.link.closure(target);
            if (environment !== null) {
                const name = reference(dispatch.link.tree, callee);
                const value = invoke(dispatch.link.tree, name, inputs);
                let inside = consuming(dispatch, target, environment, value, gives.same(givesValue) ? result : null);
                const last = !incoming && position + 1 === rowCount(rows);
                if (gives.same(givesNothing) && !last) {
                    inside.append(dispatch.link.tree.addStatement(new Return(null)));
                }
                dispatch.branch(row.number, !last, inside);
                continue;
            }
        } else if (is<Id<InstanceKey>>(target)) {
            giveLoop(dispatch, inputs, dispatch.link.layout.looped(dispatch.link.layout.bodies.instance(target)));
            const count = dispatch.link.program.instance(target).signature.inputs.count;
            dispatch.passes(inputs, count, false);
            callee = dispatch.link.instance(target);
        } else if (is<Id<ExternalKey>>(target)) {
            const count = dispatch.link.program.external(target).signature.inputs.count;
            dispatch.passes(inputs, count, false);
            const value = foreignCall(dispatch.link, dispatch.loop, target, inputs, null);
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
        dispatch.incoming(type, "call", consumes, consumes, gives);
    } else if (rowCount(rows) === 0) {
        dispatch.nothing();
    }
    const fails = dispatch.link.layout.selected.facts.failures.value(type);
    return dispatch.finish(name, conventionRead, result, fails);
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
    const stored = valueType(dispatch.link, concrete);
    let form = stored;
    if (readsLoans(dispatch.link, concrete)) {
        const read = dispatch.link.plain(originRead);
        form = readFrom(dispatch.link, stored, read, null);
    }
    const place = applied(dispatch.link, owned ? runtimeTakeobject : runtimeKnown, form, object);
    if (owned) {
        return place;
    }
    const value = load(dispatch.link.tree, place, true);
    return dispatch.link.layout.loans.cell(concrete) ? holding(dispatch.link, value, heldRead) : value;
}

// Use the same native method for direct and interface calls.
function requiring(link: mut<Link>, type: TypeId, position: uint32, signature: CallSignature): Method {
    let result = givenType(link, signature.result, signature.content.owned(), signature.content.mutable());
    if (result !== null && signature.content.read() && link.layout.views.receivers(type) !== 0) {
        const origins = link.program.types.binding(signature.origins);
        if (origins.count() === 1 && origins.at(0).parameter === null) {
            const read = link.plain(originRead);
            result = readFrom(link, result, read, null);
        }
    }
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
        dispatch.takes(form, content, false);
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
        const count = dispatch.link.layout.views.receivers(type);
        const receiver =
            count === 0 ? received(dispatch, concrete, taken) : readSubject(dispatch.link, count, row.number, concrete);
        const method = dispatch.link.names.methods.name(id);
        let name: ExpressionId;
        if (method === null) {
            inputs.append(receiver);
            const callee = dispatch.link.instance(id);
            name = reference(dispatch.link.tree, callee);
        } else {
            name = member(dispatch.link.tree, receiver, method);
        }
        dispatch.passes(inputs, own.inputs.count - 1, false);
        const value = invoke(dispatch.link.tree, name, inputs);
        dispatch.calls(row, !incoming && index + 1 === rowCount(rows), value, gives);
    }
    const methodName = dispatch.link.names.methods.requirement(type, position);
    if (incoming) {
        const first = dispatch.link.program.at(signature.inputs, 0);
        const consume = dispatch.link.program.input(first).content.owned();
        dispatch.incoming(type, methodName, consume, false, gives);
    } else if (rowCount(rows) === 0) {
        dispatch.nothing();
    }
    const requirement = dispatch.link.program.requirementAt(type, position);
    const fails = dispatch.link.layout.selected.facts.failures.requirement(requirement);
    return dispatch.finish(methodName, conventionRead, result, fails);
}

// The end of an environment or of an object in its block, or null if there is no block.
function endOf(dispatch: mut<Dispatch>, target: ClosureId | InstanceId | DeliveryId | ExternalId): Statement | null {
    if (is<Id<ClosureKey>>(target)) {
        if (captureCount(dispatch.link, target) === 0) {
            return null;
        }
        const object = dispatch.part(objectName);
        const loop = dispatch.loop;
        return endObject(dispatch.link, target, object, loop);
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
    const named = planned(link, type) ? openEnd(link) : null;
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
        const target = row.target;
        if (named !== null && is<Id<ClosureKey>>(target) && endsThrowing(dispatch.link, target)) {
            const end = passed(dispatch.link, inside);
            inside = new IdList<Statement>();
            inside.append(dispatch.link.tree.addStatement(end));
        }
        dispatch.branch(row.number, true, inside);
    }
    if (dispatch.link.layout.outside.gives(type)) {
        let inside = new IdList<Statement>();
        const object = dispatch.part(objectName);
        nativeEnd(dispatch.link, type, object, dispatch.loop, inside);
        if (named !== null && throws) {
            const end = passed(dispatch.link, inside);
            inside = new IdList<Statement>();
            inside.append(dispatch.link.tree.addStatement(end));
        }
        dispatch.branch(nativeCode, true, inside);
    }
    if (named === null) {
        return dispatch.finish(releaseName, conventionEnd, null, throws);
    }
    const routine = dispatch.finish(releaseName, conventionEnd, null, true).routine;
    return closeEnd(dispatch.link, named, routine);
}

// A synchronous wrapper supplies the executor loan only to its closed call.
function callbackMethod(link: mut<Link>, type: TypeId, owned: boolean, fresh: boolean): Method {
    const access = link.program.types.resultBinding(type).access;
    const given = link.program.types.resultType(type);
    const result = givenType(link, given, access.value(), access.mutable());
    const gives = resultOf(link, given);
    const count = link.program.types.parameterCount(type);
    let dispatch = new Dispatch(link);
    if (dispatch.link.layout.valueLooped(type)) {
        const executor = dispatch.part("executor");
        dispatch.loop = owned ? executor : load(dispatch.link.tree, executor, false);
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const input = dispatch.link.program.types.parameterType(type, i);
        const access = dispatch.link.program.types.parameterAccess(type, i);
        dispatch.takes(input, access, fresh);
    }
    let inputs = new IdList<Expression>();
    const fn = dispatch.part("f");
    giveLoop(dispatch, inputs, dispatch.link.layout.valueLooped(type));
    dispatch.passes(inputs, count, false);
    const callee = member(
        dispatch.link.tree,
        fn,
        owned && dispatch.link.program.callableOnce(type) ? keptName : "call",
    );
    const value = invoke(dispatch.link.tree, callee, inputs);
    dispatch.forward(value, gives);
    return dispatch.finish("invoke", conventionRead, result, true);
}

function callbackEnd(link: mut<Link>, type: TypeId): Method {
    let statements = new IdList<Statement>();
    if (link.layout.releasing.has(type)) {
        const self = link.tree.addExpression(receiver);
        const value = member(link.tree, self, "f");
        let given = new IdList<Expression>();
        const action = movedOut(link, type, value);
        const callee = member(link.tree, action, releaseName);
        if (link.layout.releaseLooped(type)) {
            given.append(member(link.tree, self, "executor"));
        }
        const call = invoke(link.tree, callee, given);
        statements.append(link.tree.addStatement(new Evaluate(call, true)));
    }
    const body = link.tree.block(statements);
    const parameters = link.tree.parameters.run(new IdList<Parameter>());
    const failure = link.runtimeType(runtimeFailure);
    return new Method(
        "end",
        conventionEnd,
        null,
        new Routine(parameters, new Outcome(null, failure), body, false, null),
    );
}

// Only the argument of a native call carries the trait and the obligation to end it.
function writeEdge(link: mut<Link>, type: TypeId, edge: Edge): void {
    const binding = link.companion(type, edge.name);
    const trait = link.library(edge.trait.module, edge.trait.name);
    const end = edge.owned ? new StructEnd(null, null, null) : null;
    const holds = holdsExecutor(link, type, edge.owned);
    const borrowed = holds && !edge.owned;
    const mutableLoans = changesLoans(link, type);
    const form = new StructForm(
        borrowed || readsLoans(link, type),
        protocolChanges(link, mutableLoans),
        copyNever,
        end,
        trait,
    );
    let fields = new IdList<StructField>();
    link.inside = true;
    const value = valueType(link, type);
    fields.append(link.tree.fields.add(new StructField("f", value)));
    if (holds) {
        const executor = loopInput(link).type;
        const form = borrowed ? pointerTo(link, executor, false) : executor;
        fields.append(link.tree.fields.add(new StructField("executor", form)));
    }
    link.inside = false;
    let methods = new IdList<Method>();
    const call = callbackMethod(link, type, edge.owned, edge.fresh);
    methods.append(link.tree.methods.add(call));
    if (edge.owned) {
        const finish = callbackEnd(link, type);
        methods.append(link.tree.methods.add(finish));
    }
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
        const pointer = callable ? objectPointer(link) : pointerTo(link, nothing, false);
        link.inside = false;
        fields.append(link.tree.fields.add(new StructField(objectName, pointer)));
        if (link.layout.views.counts(type)) {
            fields.append(link.tree.fields.add(new StructField(countName, code)));
        }
    }
}

// Whether native code owns a value of this type that is called once.
function keepsOnce(link: Link, type: TypeId): boolean {
    if (!link.program.callableOnce(type)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(link.names.functions.edges); i += 1) {
        const edge: Edge = link.names.functions.edge(i);
        if (edge.type === type.position && edge.owned) {
            return true;
        }
    }
    return false;
}

// The struct of a function type or of an interface: a number that says which function or class it is, and its object.
export function writeDispatch(link: mut<Link>, type: TypeId): void {
    const seen = link.program.interfaceLayout(type);
    const count = seen === null ? null : seen.requirements.count;
    const binding = link.struct(type);
    let fields = new IdList<StructField>();
    const receivers = link.layout.views.receivers(type);
    dispatchFields(link, type, fields, receivers, count === null);
    let methods = new IdList<Method>();
    if (receivers > 1 && link.names.families.changes.separate(type)) {
        receiverConstructors(link, type, fields, methods);
    }
    if (count === null) {
        const method = calling(link, type, "call");
        methods.append(link.tree.methods.add(method));
        if (link.layout.launched(type)) {
            const own = calling(link, type, launchName);
            methods.append(link.tree.methods.add(own));
        }
        if (keepsOnce(link, type)) {
            const kept = calling(link, type, keptName);
            methods.append(link.tree.methods.add(kept));
        }
    } else {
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
            : new StructForm(
                  readsLoans(link, type),
                  headerChanges(link, type),
                  receivers > 1 ? copySilent : copyBits,
                  null,
                  null,
              );
    const all = link.tree.fields.run(fields);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, all, functions, null));
    // An edge has only the function. Its ordinary dispatch already knows every supplier.
    for (let i: uint32 = 0; i < rowCount(link.names.functions.edges); i += 1) {
        const edge: Edge = link.names.functions.edge(i);
        if (edge.type === type.position) {
            writeEdge(link, type, edge);
        }
    }
}
