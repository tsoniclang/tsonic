import { headerChanges } from "../frame/origins.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceId } from "@core/storage/key";
import { Error, move } from "@platform/core";
import type { mut, uint32 } from "@platform/core";
import {
    kindArray,
    kindList,
    kindNominal,
    kindRecord,
    kindSequence,
    kindUnion,
    produces,
} from "@types/domains/domains";
import { carrierUnsafeCell } from "@types/rows/carrier";
import type { TypeId } from "@types/rows/type-rows";
import { applied, runtimeCall } from "../adapters/apply.js";
import {
    binary,
    invoke,
    invoke0,
    invoke1,
    invoke2,
    member,
    method0,
    method1,
    method2,
    reference,
    take,
} from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { movedOut, still } from "../slots/moved.js";
import { frameArgument } from "../frame/arguments.js";
import { ownReads } from "../types/typing.js";
import { releaseName } from "../../layout/view.js";
import { fieldRun, ownStruct, genericClass, openField } from "../../layout/class.js";
import { insideOf } from "../../layout/step.js";
import { dispatched } from "../../layout/union.js";
import { stepBinding, stepRelease } from "./input.js";
import { calledRoutine } from "../types/chooser.js";
import {
    runtimeEndvalue,
    runtimeFailure,
    runtimeLeaving,
    runtimePlanned,
    runtimeEndarray,
    runtimeEndlist,
    runtimeEnd,
    runtimeEndmaybe,
    runtimeRaised,
    runtimeRaisedas,
} from "../../runtime/catalog.js";
import type { RuntimeName } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { Member, receiver } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicNever, intrinsicOptional } from "../../tree/intrinsic.js";
import { copyNever, copyWritten, Method, StructEnd, StructForm } from "../../tree/item.js";
import type { Run } from "../../tree/run.js";
import type { CopyForm } from "../../tree/item.js";
import { absent } from "../../tree/literal.js";
import { operatorIsNot } from "../../tree/operator.js";
import { Assign, Evaluate, Handler, If, Inferred, Protect, Raise, Variable } from "../../tree/statement.js";
import type { Statement } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";
import { conventionEnd, type Type, TypeParameter } from "../../tree/type.js";

// Whether a value of the type has a function `release` without inputs, as the containers of the runtime call it.
export function planned(link: Link, type: TypeId): boolean {
    return link.layout.standaloneEnd(link.program, type);
}

// The error type that a failing call names.
function raising(link: mut<Link>): Id<Type> {
    const named = link.raises;
    return named === null ? link.runtimeType(runtimeFailure) : named;
}

// Whether a failing end of the type raises the error type that its caller names. Every other one raises `Failure`.
function raisesAny(link: Link, type: TypeId): boolean {
    if (link.layout.steps.at(type) !== null) {
        return false;
    }
    const carrier = link.program.types.carrier(type);
    if (carrier !== null) {
        return raisesAny(link, carrier.element);
    }
    if (ownStruct(link.program, type) || dispatched(link.program.types.kind(type))) {
        return planned(link, type);
    }
    return !produces(link.program.types.kind(type));
}

// Whether this end leaves `Failure` in a function whose caller names the error type.
function converted(link: Link, type: TypeId): boolean {
    return link.raises !== null && link.layout.releasing.throws(type) && !raisesAny(link, type);
}

// def release[E: Raised = Never](deinit self) raises E
// The body comes between the two calls: its ends name `E`.
export function openEnd(link: mut<Link>): TypeParameter {
    const binding = link.tree.bindings.add(new Binding("E"));
    const error = link.plain(binding);
    link.raises = error;
    const bound = link.runtimeType(runtimeRaised);
    const never = link.plain(intrinsicNever);
    return new TypeParameter(binding, bound, never);
}

export function closeEnd(link: mut<Link>, error: TypeParameter, routine: Routine): Method {
    let variables = new IdList<TypeParameter>();
    variables.append(link.tree.typeParameters.add(error));
    let method = new Method(releaseName, conventionEnd, null, routine);
    method.variables = link.tree.typeParameters.run(variables);
    link.raises = null;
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

// Both callers have the element from insideOf. The third form is the optional.
function container(link: Link, type: TypeId): RuntimeName {
    const kind = link.program.types.kind(type);
    if (kind.same(kindList)) {
        return runtimeEndlist;
    }
    if (kind.same(kindArray)) {
        return runtimeEndarray;
    }
    return runtimeEndmaybe;
}

// The call that ends a value with a planned release. `value` is moved into it.
export function released(link: mut<Link>, type: TypeId, value: ExpressionId, loop: ExpressionId | null): ExpressionId {
    if (link.layout.releasing.whole(type)) {
        return runtimeCall(link, runtimeEndvalue, value);
    }
    const looped = link.layout.releaseLooped(type);
    const step = link.layout.steps.at(type);
    if (step !== null) {
        const name = link.common(stepRelease(step));
        const callee = reference(link.tree, name);
        return loop !== null && looped ? invoke2(link.tree, callee, value, loop) : invoke1(link.tree, callee, value);
    }
    const carrier = link.program.types.carrier(type);
    if (carrier !== null) {
        if (!carrier.kind.same(carrierUnsafeCell)) {
            return runtimeCall(link, runtimeEndvalue, value);
        }
        const item = method0(link.tree, value, "opencell");
        if (!link.layout.releasing.has(carrier.element)) {
            return runtimeCall(link, runtimeEndvalue, item);
        }
        return released(link, carrier.element, item, loop);
    }
    const kind = link.program.types.kind(type);
    if (ownStruct(link.program, type) || dispatched(kind)) {
        if (loop !== null && looped) {
            return method1(link.tree, value, releaseName, loop);
        }
        if (!planned(link, type) || !link.layout.releasing.throws(type)) {
            return method0(link.tree, value, releaseName);
        }
        let errors = new IdList<Type>();
        errors.append(raising(link));
        const named = link.tree.types.run(errors);
        const callee = link.tree.addExpression(new Member(value, releaseName, named));
        return invoke0(link.tree, callee);
    }
    if (produces(kind)) {
        return releaseProducer(link, type, value, loop);
    }
    const inside = insideOf(link.program, type);
    if (inside === null) {
        throw new Error("Expected a type with a release");
    }
    return containerRelease(link, type, inside, value);
}

// A task or a sequence, whether released directly or as a step.
export function releaseProducer(
    link: mut<Link>,
    type: TypeId,
    value: ExpressionId,
    loop: ExpressionId | null,
): ExpressionId {
    const loan = link.layout.releaseLooped(type);
    if (link.program.types.kind(type).same(kindSequence)) {
        const input = frameArgument(link, loop, loan);
        return method1(link.tree, value, "release", input);
    }
    const demanding = loan || loop !== null;
    const input = frameArgument(link, loop, demanding);
    const inline = !demanding && link.layout.selected.facts.driver.executor !== null;
    const close = link.common(inline ? closeInline : closeFrames);
    const dispatch = reference(link.tree, close);
    return method2(link.tree, value, "release", input, dispatch);
}

// The call of the runtime that releases the values in a container, for values with a function `release`.
export function containerRelease(link: mut<Link>, type: TypeId, inside: TypeId, value: ExpressionId): ExpressionId {
    if (!planned(link, inside)) {
        throw new Error("Expected a container of values with a release");
    }
    const name = container(link, type);
    if (!link.layout.releasing.throws(inside)) {
        return runtimeCall(link, name, value);
    }
    const error = raising(link);
    return applied(link, name, error, value);
}

// The statement that ends an owner. What Mojo releases by itself is only taken out of its place.
export function ending(link: mut<Link>, type: TypeId, value: ExpressionId, loop: ExpressionId | null): Statement {
    if (!link.layout.releasing.has(type)) {
        return new Evaluate(value, false);
    }
    const end = new Evaluate(released(link, type, value, loop), true);
    if (!converted(link, type)) {
        return end;
    }
    let statements = new IdList<Statement>();
    statements.append(link.tree.addStatement(end));
    return passed(link, statements);
}

// Whether the value has an end that only its type argument knows: end[E](value^)
export function opens(link: Link, source: TypeId | null): boolean {
    return link.variables !== null && source !== null && link.names.families.generics.owns(link.program, source);
}

// The generic end needs a bound that can release a value without an executor or a typed step.
export function boundEnd(link: Link, source: TypeId | null, type: TypeId): boolean {
    return !link.layout.typedEnd(type) && opens(link, source);
}

export function openRelease(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    if (!link.layout.releasing.throws(type)) {
        return runtimeCall(link, runtimeEnd, value);
    }
    const error = raising(link);
    return applied(link, runtimeEnd, error, value);
}

// The same for a value with the type of its declaration.
export function declaredEnding(
    link: mut<Link>,
    source: TypeId | null,
    type: TypeId,
    value: ExpressionId,
    loop: ExpressionId | null,
): Statement {
    const step = stepBinding(link, source, type);
    if (step !== null) {
        const callee = reference(link.tree, step);
        return new Evaluate(invoke1(link.tree, callee, value), true);
    }
    if (!boundEnd(link, source, type)) {
        return ending(link, type, value, loop);
    }
    return new Evaluate(openRelease(link, type, value), true);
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
    endField(
        this: mut<Endings>,
        link: mut<Link>,
        name: string,
        parameter: boolean,
        type: TypeId,
        loop: ExpressionId | null,
    ): void {
        const self = link.tree.addExpression(receiver);
        const place = member(link.tree, self, name);
        const throws = link.layout.releasing.throws(type);
        if (parameter && !link.layout.typedEnd(type)) {
            const owner = take(link.tree, place);
            const end = openRelease(link, type, owner);
            this.add(link, new Evaluate(end, true), throws);
            return;
        }
        const statement = fieldEnding(link, type, place, loop);
        if (converted(link, type)) {
            this.native(link, statement, throws);
        } else {
            this.add(link, statement, throws);
        }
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
    const method = link.names.methods.name(hook);
    let inputs = new IdList<Expression>();
    if (link.layout.looped(link.layout.bodies.instance(hook))) {
        if (loop === null) {
            throw new Error("Expected a body that has the loop");
        }
        inputs.append(loop);
    }
    if (method !== null) {
        const receiverMethod = member(link.tree, value, method);
        return invoke(link.tree, receiverMethod, inputs);
    }
    inputs.append(value);
    if (link.names.families.stepInputs.at(hook) !== null && link.names.families.routine(hook)) {
        const supplied = calledRoutine(link, hook, null, inputs);
        return invoke(link.tree, supplied, inputs);
    }
    const binding = link.instance(hook);
    const callee = reference(link.tree, binding);
    return invoke(link.tree, callee, inputs);
}

// The parameters of a shared struct that its objects own. Null if they own none.
function heldParameters(link: mut<Link>, type: TypeId): Run<TypeParameter> | null {
    const variables = link.variables;
    const positions = link.names.families.held(link.program, type);
    if (variables === null || positions.count() === 0) {
        return null;
    }
    let result = new IdList<TypeParameter>();
    for (let i: uint32 = 0; i < positions.count(); i += 1) {
        result.append(link.tree.typeParameters.item(variables, positions.at(i)));
    }
    return link.tree.typeParameters.run(result);
}

// Whether the struct of a class or a record has parameters that stand for different ends and copies.
function shares(link: Link, type: TypeId): boolean {
    const kind = link.program.types.kind(type);
    return link.names.families.applied(type) && (kind.same(kindNominal) || kind.same(kindRecord));
}

// Whether every application of the struct has a planned end.
function endsAlways(link: Link, type: TypeId): boolean {
    if (genericClass(link.program, type)) {
        return link.names.families.generics.ending(link.program, type);
    }
    const fields = fieldRun(link.program, type);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = link.program.field(link.program.at(fields, i));
        const declared = openField(link.program, link.names.families.source, type, i);
        const open = declared !== null && link.names.families.generics.owns(link.program, declared);
        if (!open && link.layout.releasing.requiresPlan(field.type)) {
            return true;
        }
    }
    return false;
}

// The head of the struct of a type.
export function structForm(link: mut<Link>, type: TypeId, copies: CopyForm): StructForm {
    let end: StructEnd | null = null;
    let copying = copies;
    let copied: Run<TypeParameter> | null = null;
    if (shares(link, type)) {
        const held = heldParameters(link, type);
        if (link.names.families.ends(type)) {
            const trait = planned(link, type) ? link.runtime(runtimePlanned) : null;
            end = new StructEnd(trait, null, endsAlways(link, type) ? null : held);
        }
        const copyable = link.names.families.copyable(link.program, link.layout, type);
        copied = copyable ? held : null;
        copying = copyable && held === null ? copyWritten : copyNever;
    } else if (link.layout.releasing.requiresPlan(type)) {
        const trait = planned(link, type) ? link.runtime(runtimePlanned) : null;
        const leaves = link.program.types.kind(type).same(kindUnion) ? link.runtime(runtimeLeaving) : null;
        end = new StructEnd(trait, leaves, null);
    }
    // A sequence has only the address of its frame.
    if (link.program.types.kind(type).same(kindSequence)) {
        return new StructForm(false, null, copying, end, null);
    }
    let form = new StructForm(ownReads(link, type), headerChanges(link, type), copying, end, null);
    form.copied = copied;
    return form;
}

export const closeFrames = "closeframes";

export const closeInline = "closeinline";
