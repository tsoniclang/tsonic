// How a value ends. One function of the runtime, end[E](value^, caller), serves every type, and a struct of its own has the
// method that this function calls.
import { headerChanges } from "../frame/origins.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceId } from "@core/storage/key";
import { Error, move } from "@platform/core";
import type { mut, owned, uint32 } from "@platform/core";
import { kindSequence, kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { applied, runtimeCall } from "../adapters/apply.js";
import { loopInput, loopParameter } from "../frame/arguments.js";
import { rebound } from "../frame/held.js";
import {
    binary,
    invoke,
    invoke0,
    invoke1,
    invoke2,
    member,
    method0,
    reference,
    take,
    typeValue,
} from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { movedOut, still } from "../slots/moved.js";
import { ownReads } from "../types/typing.js";
import { releaseName } from "../../layout/view.js";
import { ownStruct } from "../../layout/class.js";
import { dispatched } from "../../layout/union.js";
import {
    runtimeBoxed,
    runtimeCalled,
    runtimeDeep,
    runtimeDeepof,
    runtimeEnd,
    runtimeEndvalue,
    runtimeFailure,
    runtimeLeaving,
    runtimePlanned,
    runtimeRaised,
    runtimeRaisedas,
    runtimeSteps,
} from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { Binary, Invoke, Member, receiver, Specialize } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import {
    intrinsicAnyType,
    intrinsicNever,
    intrinsicNoneType,
    intrinsicOptional,
    intrinsicRebind,
} from "../../tree/intrinsic.js";
import { copyNever, copyWritten, Method, StructDepth, StructEnd, StructForm } from "../../tree/item.js";
import type { Run } from "../../tree/run.js";
import type { CopyForm } from "../../tree/item.js";
import { absent, TruthLiteral } from "../../tree/literal.js";
import { operatorIsNot, operatorOr } from "../../tree/operator.js";
import { Assign, Evaluate, Handler, If, Inferred, Protect, Raise, Variable } from "../../tree/statement.js";
import type { Statement } from "../../tree/statement.js";
import { Routine } from "../../tree/routine.js";
import { conventionEnd, conventionRead, Outcome, Parameter, type Type, TypeParameter } from "../../tree/type.js";

// The error type that a failing call names.
function raising(link: mut<Link>): Id<Type> {
    const named = link.raises;
    return named === null ? link.runtimeType(runtimeFailure) : named;
}

// The error type of an end: nothing where no end of the type can fail.
function errorOf(link: mut<Link>, type: TypeId): Id<Type> {
    return link.layout.throws(type) ? raising(link) : link.plain(intrinsicNever);
}

// The executor for a body that needs it. A function whose caller can have none takes an input of any type.
export function executorOf(link: mut<Link>, loop: ExpressionId): ExpressionId {
    return link.caller === null ? loop : rebound(link, intrinsicRebind, loopInput(link).type, loop);
}

// The head of a method that ends its object. The body comes between the two calls: its ends name `E`.
export class EndHead {
    readonly variables: IdList<TypeParameter>;
    readonly inputs: IdList<Parameter>;
    // Null if no end of the struct can use an executor.
    readonly loop: ExpressionId | null;
    constructor(variables: owned<IdList<TypeParameter>>, inputs: owned<IdList<Parameter>>, loop: ExpressionId | null) {
        this.variables = move(variables);
        this.inputs = move(inputs);
        this.loop = loop;
    }
}

// The type of the executor input: C
export function callerVariable(link: mut<Link>, variables: mut<IdList<TypeParameter>>): Id<Type> {
    const binding = link.tree.bindings.add(new Binding("C"));
    const bound = link.plain(intrinsicAnyType);
    variables.append(link.tree.typeParameters.add(new TypeParameter(binding, bound, null)));
    return link.plain(binding);
}

// def release[E: Raised = Never](deinit self) raises E
// def release[E: Raised, C: AnyType](deinit self, caller: C) raises E
export function openEnd(link: mut<Link>, looped: boolean): EndHead {
    let variables = new IdList<TypeParameter>();
    let inputs = new IdList<Parameter>();
    const binding = link.tree.bindings.add(new Binding("E"));
    const bound = link.runtimeType(runtimeRaised);
    const usual = looped ? null : link.plain(intrinsicNever);
    variables.append(link.tree.typeParameters.add(new TypeParameter(binding, bound, usual)));
    link.raises = link.plain(binding);
    let loop: ExpressionId | null = null;
    if (looped) {
        const type = callerVariable(link, variables);
        const given = link.tree.bindings.add(new Binding("caller"));
        inputs.append(link.tree.parameters.add(new Parameter(conventionRead, given, type)));
        link.caller = type;
        loop = reference(link.tree, given);
    }
    return new EndHead(move(variables), move(inputs), loop);
}

export function closeEnd(link: mut<Link>, head: EndHead, statements: IdList<Statement>): Method {
    const body = link.tree.block(statements);
    const parameters = link.tree.parameters.run(head.inputs);
    const routine = new Routine(parameters, new Outcome(null, link.raises), body, false, null);
    let method = new Method(releaseName, conventionEnd, null, routine);
    method.variables = link.tree.typeParameters.run(head.variables);
    link.raises = null;
    link.caller = null;
    return method;
}

// raised[E](failure^)
function raisedAs(link: mut<Link>, failure: ExpressionId): ExpressionId {
    const error = link.raises;
    const caught = take(link.tree, failure);
    return error === null ? caught : applied(link, runtimeRaisedas, error, caught);
}

// try: step
// except failure: raise raised[E](failure^)
export function passed(link: mut<Link>, statements: IdList<Statement>): Statement {
    const body = link.tree.block(statements);
    const failure = link.tree.bindings.add(new Binding("failure"));
    const caught = reference(link.tree, failure);
    const error = raisedAs(link, caught);
    let again = new IdList<Statement>();
    again.append(link.tree.addStatement(new Raise(error)));
    return new Protect(body, new Handler(failure, link.tree.block(again)), null);
}

// NoneType(), for an end that no executor of this caller can reach.
function caller(link: mut<Link>, type: TypeId, loop: ExpressionId | null): ExpressionId {
    if (loop !== null && (link.caller !== null || link.layout.releaseLooped(type))) {
        return loop;
    }
    const none = link.plain(intrinsicNoneType);
    return invoke0(link.tree, typeValue(link.tree, none));
}

// Whether the value has a method of its own that ends it without a traversal.
export function direct(link: Link, type: TypeId): boolean {
    const own = ownStruct(link.program, type) || dispatched(link.program.types.kind(type));
    return own && !link.program.types.open(type) && !link.layout.ends.deep(type);
}

// The call that ends a value with a planned release. `value` is moved into it.
export function released(link: mut<Link>, type: TypeId, value: ExpressionId, loop: ExpressionId | null): ExpressionId {
    if (!link.program.types.open(type) && link.layout.releasing.whole(type)) {
        return runtimeCall(link, runtimeEndvalue, value);
    }
    let errors = new IdList<Type>();
    const error = errorOf(link, type);
    if (direct(link, type)) {
        const looped = link.layout.ends.looped(type);
        if (!looped && !link.layout.throws(type)) {
            return method0(link.tree, value, releaseName);
        }
        errors.append(error);
        const named = link.tree.types.run(errors);
        const callee = link.tree.addExpression(new Member(value, releaseName, named));
        if (!looped) {
            return invoke0(link.tree, callee);
        }
        const given = caller(link, type, loop);
        return invoke1(link.tree, callee, given);
    }
    const given = caller(link, type, loop);
    const binding = link.runtime(runtimeEnd);
    if (!link.layout.throws(type)) {
        const plain = reference(link.tree, binding);
        return invoke2(link.tree, plain, value, given);
    }
    errors.append(error);
    const callee = link.tree.addExpression(new Specialize(binding, link.tree.types.run(errors)));
    return invoke2(link.tree, callee, value, given);
}

// The statement that ends an owner. What Mojo releases by itself is only taken out of its place.
export function ending(link: mut<Link>, type: TypeId, value: ExpressionId, loop: ExpressionId | null): Statement {
    if (!link.layout.ended(type)) {
        return new Evaluate(value, false);
    }
    return new Evaluate(released(link, type, value, loop), true);
}

// A run of releases in plan order. Only a step that can fail needs a handler.
// The rest of the run must occur once, even in the native code Mojo generates.
export class Endings {
    private statements: IdList<Statement>;
    // 0: it cannot fail. 1: it raises the error of this function. 2: it raises `Failure`, and this function another type.
    private throwing: Uint32Vector;

    constructor() {
        this.statements = new IdList<Statement>();
        this.throwing = new Uint32Vector(0xffff_ffff);
    }

    add(this: mut<Endings>, link: mut<Link>, statement: Statement, throws: boolean): void {
        this.include(link.tree.addStatement(statement), throws);
    }

    // A step that raises `Failure`, also where the function raises the type that its caller names.
    native(this: mut<Endings>, link: mut<Link>, statement: Statement, throws: boolean): void {
        this.statements.append(link.tree.addStatement(statement));
        this.throwing.append(throws ? (link.raises === null ? 1 : 2) : 0);
    }

    include(this: mut<Endings>, statement: Id<Statement>, throws: boolean): void {
        this.statements.append(statement);
        this.throwing.append(throws ? 1 : 0);
    }

    count(): uint32 {
        return this.statements.count();
    }

    // Whether something follows a step that can fail.
    private protects(routed: boolean): boolean {
        for (let position: uint32 = 0; position < this.throwing.count(); position += 1) {
            if (this.throwing.at(position) !== 0) {
                return routed || position + 1 < this.throwing.count();
            }
        }
        return false;
    }

    finish(link: mut<Link>): IdList<Statement> {
        return this.run(link, null, null);
    }

    // In a handler the incoming failure continues unless a later release fails.
    failed(link: mut<Link>, failure: Id<Binding>): IdList<Statement> {
        return this.run(link, failure, null);
    }

    routed(link: mut<Link>, passing: IdList<Statement>): IdList<Statement> {
        return this.run(link, null, passing);
    }

    private run(link: mut<Link>, failure: Id<Binding> | null, passing: IdList<Statement> | null): IdList<Statement> {
        let result = new IdList<Statement>();
        const caught = failure === null ? null : reference(link.tree, failure);
        const incoming = caught === null ? null : take(link.tree, caught);
        if (!this.protects(passing !== null && passing.count() !== 0)) {
            for (let position: uint32 = 0; position < this.statements.count(); position += 1) {
                const step = this.statements.at(position);
                if (this.throwing.at(position) === 2) {
                    let inside = new IdList<Statement>();
                    inside.append(step);
                    const end = passed(link, inside);
                    result.append(link.tree.addStatement(end));
                } else {
                    result.append(step);
                }
            }
            if (incoming !== null) {
                result.append(link.tree.addStatement(new Raise(incoming)));
            }
            return move(result);
        }
        const pending = link.tree.bindings.add(new Binding("pending"));
        const error = raising(link);
        const type = incoming === null ? link.typeOf1(intrinsicOptional, error) : error;
        const initial = incoming ?? link.tree.addExpression(absent);
        result.append(link.tree.addStatement(new Variable(pending, type, initial)));
        for (let position: uint32 = 0; position < this.statements.count(); position += 1) {
            const step = this.statements.at(position);
            const throwing = this.throwing.at(position);
            result.append(throwing === 0 ? step : kept(link, step, pending, throwing === 2));
        }
        const held = reference(link.tree, pending);
        if (incoming !== null) {
            const last = take(link.tree, held);
            result.append(link.tree.addStatement(new Raise(last)));
            return move(result);
        }
        const none = link.tree.addExpression(absent);
        const test = binary(link.tree, operatorIsNot, held, none);
        const again = reference(link.tree, pending);
        // Only the nonempty branch rethrows the pending error.
        const last = method0(link.tree, again, "take");
        let raise = new IdList<Statement>();
        if (passing !== null) {
            for (let i: uint32 = 0; i < passing.count(); i += 1) {
                raise.append(passing.at(i));
            }
        }
        raise.append(link.tree.addStatement(new Raise(last)));
        const yes = link.tree.block(raise);
        result.append(link.tree.addStatement(new If(test, yes, null)));
        return move(result);
    }

    // The end of a field with a planned release.
    endField(this: mut<Endings>, link: mut<Link>, name: string, type: TypeId, loop: ExpressionId | null): void {
        const self = link.tree.addExpression(receiver);
        const place = member(link.tree, self, name);
        const statement = fieldEnding(link, type, place, loop);
        this.add(link, statement, link.layout.throws(type));
    }
}

// try: step
// except failure: pending = failure^
function kept(link: mut<Link>, step: Id<Statement>, pending: Id<Binding>, native: boolean): Id<Statement> {
    let inside = new IdList<Statement>();
    inside.append(step);
    const body = link.tree.block(inside);
    const failure = link.tree.bindings.add(new Binding("failure"));
    const target = reference(link.tree, pending);
    const caught = reference(link.tree, failure);
    const value = native ? raisedAs(link, caught) : take(link.tree, caught);
    let store = new IdList<Statement>();
    store.append(link.tree.addStatement(new Assign(target, value)));
    const handler = new Handler(failure, link.tree.block(store));
    return link.tree.addStatement(new Protect(body, handler, null));
}

// Move the field into the entry with the struct's actual origins.
export function fieldEnding(link: mut<Link>, type: TypeId, place: ExpressionId, loop: ExpressionId | null): Statement {
    const moved = movedOut(link, type, place);
    const call = released(link, type, moved, loop);
    return new Evaluate(call, true);
}

// Mojo ends the fields of a consumed object at their last use, so a field that a finally block ends gets a name.
export function takenField(
    link: mut<Link>,
    type: TypeId,
    place: ExpressionId,
    statements: mut<IdList<Statement>>,
): ExpressionId {
    const name = link.tree.bindings.add(new Binding("operation"));
    const owner = still(link.program, type) ? place : take(link.tree, place);
    statements.append(link.tree.addStatement(new Inferred(name, owner, false)));
    return reference(link.tree, name);
}

// The call of a hook.
export function hooked(
    link: mut<Link>,
    hook: InstanceId,
    value: ExpressionId,
    loop: ExpressionId | null,
): ExpressionId {
    const number = link.layout.bodies.instance(hook);
    const method = link.names.methods.name(hook);
    let inputs = new IdList<Expression>();
    if (method === null) {
        inputs.append(value);
    }
    if (link.layout.looped(number)) {
        if (loop === null) {
            throw new Error("Expected a body that has the loop");
        }
        inputs.append(link.layout.routines.optionalExecutor(number) ? loop : executorOf(link, loop));
    }
    if (method !== null) {
        const receiverMethod = member(link.tree, value, method);
        return invoke(link.tree, receiverMethod, inputs);
    }
    const binding = link.instance(hook);
    const callee = reference(link.tree, binding);
    return invoke(link.tree, callee, inputs);
}

// The parameters of a struct whose arguments decide something, out of its head.
function chosen(link: mut<Link>, type: TypeId, copies: boolean): Run<TypeParameter> | null {
    const header = link.header();
    const parameters = link.layout.generics.parameters(type);
    let result = new IdList<TypeParameter>();
    for (let i: uint32 = 0; header !== null && i < parameters.count(); i += 1) {
        if (copies ? link.layout.generics.holds(type, i) : link.layout.ends.depends(type, i)) {
            result.append(link.tree.typeParameters.item(header, i));
        }
    }
    return result.count() === 0 ? null : link.tree.typeParameters.run(result);
}

// Whether a class or a record has a copy whenever its arguments have one.
function copyable(link: Link, type: TypeId): boolean {
    const copier = link.program.types.open(type)
        ? null
        : link.program.cloneMethod(link.program.types.nominalOwner(type));
    return copier === null && link.layout.copyable(link.program, link.layout.generics.pattern(type));
}

// deep[Self.T]() or deep[Self.U]()
function depth(link: mut<Link>, type: TypeId): ExpressionId {
    if (link.layout.ends.alwaysDeep(link.program, type)) {
        return link.tree.addExpression(new TruthLiteral(true));
    }
    let result: ExpressionId | null = null;
    const parameters = link.layout.generics.parameters(type);
    for (let i: uint32 = 0; i < parameters.count(); i += 1) {
        if (!link.layout.generics.holds(type, i) || link.program.types.staticDomain(parameters.at(i)) !== null) {
            continue;
        }
        const argument = link.parameter(parameters.at(i));
        const inputs = new IdList<Expression>();
        const binding = link.runtime(runtimeDeepof);
        let types = new IdList<Type>();
        types.append(argument);
        const callee = link.tree.addExpression(new Specialize(binding, link.tree.types.run(types)));
        const asks = link.tree.addExpression(new Invoke(callee, link.tree.expressions.run(inputs), false));
        const before = result;
        result = before === null ? asks : link.tree.addExpression(new Binary(operatorOr, before, asks));
    }
    return result ?? link.tree.addExpression(new TruthLiteral(true));
}

// Steps, Deep and Boxed, for a struct whose values can contain such values again.
function depthOf(link: mut<Link>, type: TypeId): StructDepth | null {
    if (!link.layout.ends.deep(type)) {
        return null;
    }
    const steps = link.runtime(runtimeSteps);
    const trait = link.runtime(runtimeDeep);
    const value = depth(link, type);
    const first = link.layout.generics.first(type);
    const boxes = link.layout.boxes.has(first) || link.layout.boxes.asks(link.layout.generics.pattern(type));
    const given = link.layout.boxes.has(first) ? null : chosen(link, type, true);
    return new StructDepth(steps, trait, value, boxes ? link.runtime(runtimeBoxed) : null, given);
}

// Whether something ends a value of the struct. A type in a signature can have layout alone, and the adapter of a native
// function ends the function value that it got.
export function endsSomewhere(link: Link, type: TypeId): boolean {
    return link.layout.generics.applied(type) || link.layout.demand.release(type) || link.layout.handed(type);
}

// The head of the struct of a type.
export function structForm(link: mut<Link>, type: TypeId, copies: CopyForm): StructForm {
    let end: StructEnd | null = null;
    let copying = copies;
    let copied: Run<TypeParameter> | null = null;
    const generic = link.layout.generics.applied(type);
    const given = generic ? chosen(link, type, false) : null;
    const always = link.layout.ends.always(type);
    if (always || given !== null) {
        const called = endsSomewhere(link, type) && !link.layout.ends.alwaysDeep(link.program, type);
        const trait = called ? link.runtime(link.layout.ends.looped(type) ? runtimeCalled : runtimePlanned) : null;
        const leaves = link.program.types.kind(type).same(kindUnion) ? link.runtime(runtimeLeaving) : null;
        end = new StructEnd(trait, leaves, always ? null : given);
    }
    if (generic) {
        const held = chosen(link, type, true);
        const can = !always && copyable(link, type);
        copied = can ? held : null;
        copying = can && held === null ? copyWritten : copyNever;
    }
    // A sequence has only the address of its frame.
    if (link.program.types.kind(type).same(kindSequence)) {
        return new StructForm(false, null, copying, end, null);
    }
    let form = new StructForm(ownReads(link, type), headerChanges(link, type), copying, end, null);
    form.copied = copied;
    form.depth = depthOf(link, type);
    return form;
}

// Frames.close[C], the function of the program that closes a frame by its number.
export const framesName = "Frames";

export function closeEntry(link: mut<Link>, type: Id<Type>): ExpressionId {
    const frames = link.plain(link.common(framesName));
    let types = new IdList<Type>();
    types.append(type);
    const run = link.tree.types.run(types);
    return link.tree.addExpression(new Member(typeValue(link.tree, frames), "close", run));
}
