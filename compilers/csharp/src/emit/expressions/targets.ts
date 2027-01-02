// The function behind a call, and how it takes each argument and gives its result.
import { Id } from "@base/identity/id";
import { type Call, Construct, Read } from "@core/bodies/expressions";
import { BindingRef, type ExpressionRef } from "@core/bodies/structure";
import { MachineTarget } from "@core/operations/machine";
import type { ClosureKey, ExternalKey, InstanceKey } from "@core/storage/key";
import { CallSignature } from "@core/storage/signature";
import type { ImplicitlyCopyable } from "@platform/core";
import { rowAt } from "@platform/list";
import {
    Callable,
    DispatchSlot,
    type Invocation,
    type PublishedExpression,
    type SelectedBody,
    type Target,
} from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import { Types } from "@types/formation/formation";
import { PassingMode, type TypeId } from "@types/rows/type-rows";
import { selectedResult, storedInput, wholeUnion } from "../../layout/loan.js";
import { type Scopes, Written } from "../../layout/scopes.js";
import { Shapes } from "../../layout/size.js";
import { slotType } from "../../layout/typing.js";
import { dispatchKey } from "../../layout/view.js";
import type { Type } from "../../tree/type.js";
import { listHome } from "../frame/bindings.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { lendsParameter } from "../types/declared.js";
import {
    type Called,
    calledOf,
    calledOn,
    formalSlot,
    givenMode,
    givesOwned,
    keptReceiver,
    memberSlot,
    operationSlot,
    Passed,
    type MemberCall,
    memberCall,
} from "../types/signature.js";

// A written function or the member that a type answers. Both have one declared form for all calls.
export class CallTarget {
    readonly called: Called | null;
    readonly member: MemberCall | null;

    constructor(called: owned<Called | null>, member: owned<MemberCall | null>) {
        this.called = move(called);
        this.member = move(member);
    }

    // The written function whose inputs say how the values are passed. Every answer of a member has the same ones.
    body(): uint32 | null {
        const called: borrow<Called | null> = this.called;
        if (called !== null) {
            return called.body;
        }
        const member: borrow<MemberCall | null> = this.member;
        return member === null ? null : member.body;
    }

    // Whether the called function keeps a loan of its receiver.
    kept(source: Source, scopes: mut<Scopes>): boolean {
        const member: borrow<MemberCall | null> = this.member;
        if (member !== null) {
            return source.layout.keptReceivers.contains(member.member);
        }
        const called: borrow<Called | null> = this.called;
        return called !== null && keptReceiver(source, scopes, called);
    }

    slot(source: Source, scopes: mut<Scopes>, body: SelectedBody, index: uint32 | null, listed: boolean): Type {
        const called: borrow<Called | null> = this.called;
        if (called !== null) {
            return formalSlot(
                source.layout.shapes,
                scopes,
                called,
                index === null ? null : inputOf(body, listed, index),
            );
        }
        const member: borrow<MemberCall | null> = this.member;
        if (member === null) {
            throw new Error("A call without a written function");
        }
        return memberSlot(source.layout.shapes, scopes, member, index);
    }
}

export function targetOf(
    source: Source,
    scopes: mut<Scopes>,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
): CallTarget {
    const called = calledOf(source, scopes, id, node);
    return called !== null
        ? new CallTarget(move(called), null)
        : new CallTarget(null, memberCall(source, scopes, id, node));
}

// The input of the body that an argument fills. A listed receiver is the first argument.
export function inputOf(body: SelectedBody, listed: boolean, index: uint32): BindingRef {
    const receiver = body.signature.receiver;
    return listed && index === 0 && receiver !== null
        ? receiver
        : rowAt(body.signature.parameters, listed ? index - 1 : index);
}

// A function with a receiver can take it as its first ordinary input. The body names it apart from its parameters.
function listedReceiver(source: Source, node: Call<Use, Invocation>, target: CallTarget): boolean {
    if (node.receiver !== null) {
        return false;
    }
    const signature = node.target.signature;
    if (is<CallSignature>(signature)) {
        return signature.receiver;
    }
    const number = target.body();
    return number !== null && source.layout.shapes.body(number).signature.receiver !== null;
}

// A type that the callee declares, as the caller names it. A value with a parameter in its type already has the type of
// its destination, since the source converts it.
export function namedBy(source: Source, declared: TypeId, own: TypeId): TypeId {
    return source.program.types.open(own) || source.program.types.open(declared) ? own : declared;
}

// The type to which the caller converts an argument.
export function argumentType(source: Source, node: Call<Use, Invocation>, target: CallTarget, index: uint32): TypeId {
    const own = source.body.expression(rowAt(node.inputs, index).expression).type;
    const signature = node.target.signature;
    const listed = listedReceiver(source, node, target);
    if (is<CallSignature>(signature)) {
        const receives = signature.receiver && !listed;
        const input = source.program.input(source.program.at(signature.inputs, receives ? index + 1 : index));
        return namedBy(source, input.type, own);
    }
    if (listed && index === 0) {
        return own;
    }
    return namedBy(source, source.program.types.parameterType(signature, listed ? index - 1 : index), own);
}

// What the call gives back, as the caller names it.
export class Output implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly content: PassingMode;
    // The type that the callee declares.
    readonly declared: TypeId;

    constructor(type: TypeId, content: PassingMode, declared: TypeId) {
        this.type = type;
        this.content = content;
        this.declared = declared;
    }
}

// Null for an operation of the language, which writes its own result.
export function outputOf(source: Source, invocation: Invocation, destination: TypeId): Output | null {
    const signature = invocation.signature;
    if (is<CallSignature>(signature)) {
        return new Output(namedBy(source, signature.result, destination), signature.content, signature.result);
    }
    const content = givenMode(source.program, invocation);
    if (content === null) {
        return null;
    }
    const declared = source.program.types.resultType(signature);
    return new Output(namedBy(source, declared, destination), content, declared);
}

// The form in which the callee gives the result.
export function outputSlot(
    source: Source,
    scopes: mut<Scopes>,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
    given: Output,
): Type {
    const target = targetOf(source, scopes, id, node);
    const number = target.body();
    if (number !== null) {
        return target.slot(source, scopes, source.layout.shapes.body(number), null, false);
    }
    const native: borrow<Target> = node.target.target;
    return is<Id<ExternalKey>>(native)
        ? operationSlot(source, scopes, calledOn(node, id), native, new Passed(given.declared, null))
        : slotType(source.layout.shapes, scopes, new Written(given.type, 0));
}

export function invocationResult(source: Source, type: Type, method: uint32): Type {
    const body = source.layout.shapes.body(method);
    const whole =
        lendsParameter(source.layout.shapes, body) || wholeUnion(source.layout.shapes.selected.unions.result(method));
    return selectedResult(source.layout.shapes.table.routines.definition(method), type, body.signature.result, whole);
}

// An input of a written function in the types of one call.
export class Formal {
    readonly slot: Type;
    readonly body: uint32;
    readonly input: BindingRef;
    readonly mode: PassingMode;
    // The function keeps the place of the value.
    readonly kept: boolean;

    constructor(source: Source, slot: Type, body: uint32, input: BindingRef, member: boolean) {
        const shapes: borrow<Shapes> = source.layout.shapes;
        const written = shapes.body(body);
        this.slot = listHome(source.layout, written, input, slot);
        this.body = body;
        this.input = input;
        this.mode = written.binding(input).mode;
        this.kept = !member && storedInput(shapes, written, input, this.slot);
    }
}

// Null for a native operation, a value that is called and a member of an interface value.
export function formalOf(
    source: Source,
    scopes: mut<Scopes>,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
    index: uint32,
): Formal | null {
    const target = targetOf(source, scopes, id, node);
    const listed = listedReceiver(source, node, target);
    const number = target.body();
    if (number !== null) {
        const body = source.layout.shapes.body(number);
        const slot = target.slot(source, scopes, body, index, listed);
        return new Formal(source, slot, number, inputOf(body, listed, index), target.member !== null);
    }
    const arrow = localBody(source, node);
    if (arrow === null) {
        return null;
    }
    const input = inputOf(source.layout.shapes.body(arrow), listed, index);
    const type = argumentType(source, node, target, index);
    return new Formal(source, slotType(source.layout.shapes, scopes, new Written(type, 0)), arrow, input, false);
}

// The body of a local function, or of an arrow that the call names itself. Its types are those of the body around it.
function localBody(source: Source, node: Call<Use, Invocation>): uint32 | null {
    const target: borrow<Target> = node.target.target;
    const callee: borrow<Use | null> = node.callee;
    let known = is<Id<ClosureKey>>(target) ? target : null;
    if (is<Callable>(target) && callee !== null) {
        const kind: borrow<PublishedExpression> = source.body.expression(callee.expression).kind;
        const root = is<Read>(kind) ? kind.root : null;
        const direct = is<BindingRef>(root) && source.body.binding(root).storage.directCallOnly;
        const value = direct ? target.known : null;
        if (is<Id<InstanceKey>>(value)) {
            return source.layout.shapes.table.routines.first(value.position);
        }
        known = is<Id<ClosureKey>>(value) ? value : null;
    }
    if (known === null) {
        return null;
    }
    return source.layout.shapes.table.routines.first(source.layout.shapes.selected.facts.bodies.closure(known));
}

// The local function of C# behind a name. Every other function value is an object.
export function localCall(frame: Frame, source: Source, callee: Use): uint32 | null {
    const node: borrow<PublishedExpression> = source.body.expression(callee.expression).kind;
    const root = is<Read>(node) ? node.root : null;
    if (!is<BindingRef>(root) || !source.body.binding(root).storage.directCallOnly) {
        return null;
    }
    return frame.homes.functions.get(root.position);
}

export function dispatchLocation(source: Source, node: Call<Use, Invocation>, index: uint32): boolean {
    const target: borrow<Target> = node.target.target;
    if (!is<DispatchSlot>(target)) {
        return false;
    }
    const binding: borrow<Use | null> = node.receiver;
    if (binding === null) {
        return false;
    }
    const identity = source.body.expression(binding.expression).type.position;
    const key = dispatchKey(identity, target.position);
    return source.layout.locations.containsKey(key) && source.layout.locations[key].contains(index);
}

// A value made for the call and lent to a parameter that another application changes inside: see(new Plain(3)). C# passes
// it with ref, which takes a variable only. Shared asks for no home, since this application only reads the value.
export function madeForPlace(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
    index: uint32,
): boolean {
    if (is<MachineTarget>(node.target.target) || !made(source, rowAt(node.inputs, index))) {
        return false;
    }
    const formal = formalOf(source, frame.scopes, id, node, index);
    return formal !== null && formal.mode.read() && formal.slot.interior;
}

export function made(source: Source, use: Use): boolean {
    const kind: borrow<PublishedExpression> = source.body.expression(use.expression).kind;
    if (!use.mode.read() || use.save !== null) {
        return false;
    }
    if (is<Call<Use, Invocation>>(kind)) {
        return givesOwned(source.program, kind.target);
    }
    return is<Construct<Use>>(kind);
}
