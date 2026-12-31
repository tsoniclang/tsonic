import { Associated, VariableName } from "../../tree/type.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceId } from "@core/storage/key";
import { Error, move } from "@platform/core";
import type { mut, uint32 } from "@platform/core";
import { kindArray, kindList, kindSequence, kindUnion, produces } from "@types/domains/domains";
import { carrierUnsafeCell } from "@types/rows/carrier";
import type { TypeId } from "@types/rows/type-rows";
import { applied, runtimeCall } from "../adapters/apply.js";
import {
    binary,
    invoke,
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
import { changesLoans, frameArgument, readsLoans, valueType } from "../types/typing.js";
import { ownStruct } from "../../layout/class.js";
import { insideOf } from "../../layout/step.js";
import { dispatched } from "../../layout/union.js";
import { concat, decimal } from "../../platform/format.js";
import {
    runtimeEndvalue,
    runtimeFailure,
    runtimeLeaving,
    runtimePlanned,
    runtimeReleasearray,
    runtimeReleaselist,
    runtimeReleasemaybe,
    runtimeValueas,
} from "../../runtime/catalog.js";
import type { RuntimeName } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { receiver } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicOptional } from "../../tree/intrinsic.js";
import { StructEnd, StructForm } from "../../tree/item.js";
import type { CopyForm } from "../../tree/item.js";
import { absent } from "../../tree/literal.js";
import { operatorIsNot } from "../../tree/operator.js";
import { Assign, Evaluate, Handler, If, Inferred, Protect, Raise, Variable } from "../../tree/statement.js";
import type { Statement } from "../../tree/statement.js";

// The name of the function that releases a value by steps.
export function stepRelease(number: uint32): string {
    return concat("release_", decimal(number));
}

// Whether a value of the type has a function `release` without inputs, as the containers of the runtime call it.
export function planned(link: Link, type: TypeId): boolean {
    return link.layout.standaloneEnd(link.program, type);
}

// Both callers have the element from insideOf. The third form is the optional.
function container(link: Link, type: TypeId): RuntimeName {
    const kind = link.program.types.kind(type);
    if (kind.same(kindList)) {
        return runtimeReleaselist;
    }
    if (kind.same(kindArray)) {
        return runtimeReleasearray;
    }
    return runtimeReleasemaybe;
}

// The call that ends a value with a planned release. `value` is moved into it.
export function released(link: mut<Link>, type: TypeId, value: ExpressionId, loop: ExpressionId | null): ExpressionId {
    return releaseCall(link, type, value, loop, false);
}

// A field retains the origins of its struct through each take from an interior cell.
function releaseCall(
    link: mut<Link>,
    type: TypeId,
    value: ExpressionId,
    loop: ExpressionId | null,
    field: boolean,
): ExpressionId {
    if (link.layout.releasing.whole(type)) {
        return runtimeCall(link, runtimeEndvalue, value);
    }
    const looped = link.layout.releaseLooped(type);
    const step = link.layout.steps.at(type);
    if (step !== null) {
        const name = link.common(stepRelease(step));
        const callee = reference(link.tree, name);
        let input = value;
        if (field && (readsLoans(link, type) || changesLoans(link, type))) {
            const form = valueType(link, type);
            input = applied(link, runtimeValueas, form, value);
        }
        return loop !== null && looped ? invoke2(link.tree, callee, input, loop) : invoke1(link.tree, callee, input);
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
        return releaseCall(link, carrier.element, item, loop, field);
    }
    const kind = link.program.types.kind(type);
    if (ownStruct(link.program, type) || dispatched(kind)) {
        return loop !== null && looped
            ? method1(link.tree, value, "release", loop)
            : method0(link.tree, value, "release");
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
    return runtimeCall(link, name, value);
}

// The statement that ends an owner. What Mojo releases by itself is only taken out of its place.
export function ending(link: mut<Link>, type: TypeId, value: ExpressionId, loop: ExpressionId | null): Statement {
    if (!link.layout.releasing.has(type)) {
        return new Evaluate(value, false);
    }
    return new Evaluate(released(link, type, value, loop), true);
}

// A run of releases in plan order. Only a step that can fail needs a handler.
// The rest of the run must occur once, even in the native code Mojo generates.
export class Endings {
    private statements: IdList<Statement>;
    private throwing: Uint32Vector;

    constructor() {
        this.statements = new IdList<Statement>();
        this.throwing = new Uint32Vector(0xffff_ffff);
    }

    add(this: mut<Endings>, link: mut<Link>, statement: Statement, throws: boolean): void {
        this.include(link.tree.addStatement(statement), throws);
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
                result.append(this.statements.at(position));
            }
            if (incoming !== null) {
                result.append(link.tree.addStatement(new Raise(incoming)));
            }
            return move(result);
        }
        const pending = link.tree.bindings.add(new Binding("pending"));
        const error = link.runtimeType(runtimeFailure);
        const type = incoming === null ? link.typeOf1(intrinsicOptional, error) : error;
        const initial = incoming ?? link.tree.addExpression(absent);
        result.append(link.tree.addStatement(new Variable(pending, type, initial)));
        for (let position: uint32 = 0; position < this.statements.count(); position += 1) {
            const step = this.statements.at(position);
            result.append(this.throwing.at(position) === 0 ? step : kept(link, step, pending));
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
}

// try: step
// except failure: pending = failure^
function kept(link: mut<Link>, step: Id<Statement>, pending: Id<Binding>): Id<Statement> {
    let inside = new IdList<Statement>();
    inside.append(step);
    const body = link.tree.block(inside);
    const failure = link.tree.bindings.add(new Binding("failure"));
    const target = reference(link.tree, pending);
    const caught = reference(link.tree, failure);
    const value = take(link.tree, caught);
    let store = new IdList<Statement>();
    store.append(link.tree.addStatement(new Assign(target, value)));
    const handler = new Handler(failure, link.tree.block(store));
    return link.tree.addStatement(new Protect(body, handler, null));
}

// Use the struct's origin for the field and the release routine's origin at its call.
export function fieldEnding(link: mut<Link>, type: TypeId, place: ExpressionId, loop: ExpressionId | null): Statement {
    const moved = movedOut(link, type, place);
    const call = releaseCall(link, type, moved, loop, true);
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

// The end of a field with a planned release.
export function endField(
    link: mut<Link>,
    endings: mut<Endings>,
    name: string,
    type: TypeId,
    loop: ExpressionId | null,
): void {
    const self = link.tree.addExpression(receiver);
    const place = member(link.tree, self, name);
    const statement = fieldEnding(link, type, place, loop);
    const throws = link.layout.releasing.throws(type);
    endings.add(link, statement, throws);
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
    const binding = link.instance(hook);
    const callee = reference(link.tree, binding);
    inputs.append(value);
    return invoke(link.tree, callee, inputs);
}

// The head of the struct of a type.
export function structForm(link: mut<Link>, type: TypeId, copies: CopyForm): StructForm {
    let end: StructEnd | null = null;
    if (link.layout.releasing.requiresPlan(type)) {
        const plain = planned(link, type);
        const trait = plain ? link.runtime(runtimePlanned) : null;
        const variables = link.variables;
        const index = variables === null ? null : link.names.families.releaseParameter(link.program, link.layout, type);
        let error = plain && link.layout.releasing.throws(type) ? link.runtimeType(runtimeFailure) : null;
        if (index !== null && variables !== null) {
            const binding = link.tree.typeParameters.at(link.tree.typeParameters.item(variables, index)).binding;
            const owner = link.plain(new VariableName(binding, true));
            error = link.plain(new Associated(owner, "Error"));
        }
        const leaves = link.program.types.kind(type).same(kindUnion) ? link.runtime(runtimeLeaving) : null;
        end = new StructEnd(trait, error, leaves);
    }
    // A sequence has only the address of its frame.
    if (link.program.types.kind(type).same(kindSequence)) {
        return new StructForm(false, false, copies, end, null);
    }
    return new StructForm(readsLoans(link, type), changesLoans(link, type), copies, end, null);
}

export const closeFrames = "closeframes";

export const closeInline = "closeinline";
