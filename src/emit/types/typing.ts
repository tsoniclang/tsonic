import { carrierType } from "./carrier.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ClassLayout } from "@core/storage/layout";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { type Kind, kindArray, kindAsyncSequence, kindAtomic, kindBoolean, kindCallable, kindGuard, kindInterface, kindList, kindMap, kindMutex,
    kindSequence, kindSet, kindShared, kindTask, kindVoid, kindWeak } from "@types/domains/domains";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../../platform/format.js";
import { ownStruct } from "../../layout/class.js";
import { loanForm, loanMaybe, loanUnion, loanValue, loanView, loanWide } from "../../layout/loan.js";
import { foreignClassName } from "../../layout/release.js";
import { nativeCount, typeName } from "../../layout/shape.js";
import { onlyArm } from "../../layout/union.js";
import { runtimeAsyncSequence, runtimeBox, runtimeGuard, runtimeKeep, runtimeLoop, runtimeLocalAtomic, runtimeMutex, RuntimeName, runtimeOrderedMap, runtimePresent,
    runtimeReturned, runtimeShared, runtimeSpace, runtimeTask, runtimeThread, runtimeUnionLoan, runtimeWeak, runtimeWhich, runtimeWideLoan } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { Intrinsic, intrinsicArray, intrinsicChange, intrinsicList, intrinsicNoneType, intrinsicOptional, intrinsicPointer, intrinsicUntracked, intrinsicRead, intrinsicSpan,
    intrinsicInt64, intrinsicUInt8 } from "../../tree/intrinsic.js";
import { Parameter, type Convention, conventionChange, conventionOwn, conventionPlace, conventionRead, CountName, originChange, originRead, SignatureInput,
    TruthName, Type, type TypeName } from "../../tree/type.js";
import { type ExpressionId, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

// The forms of a type of the program: what `Link` knows them by.
const formValue: uint32 = 0;
const formRead: uint32 = 1;
const formChange: uint32 = 2;

export function typeOf1(link: mut<Link>, name: TypeName, first: Id<Type>): Id<Type> {
    let inputs = new IdList<Type>();
    inputs.append(first);
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(name, run));
}

export function typeOf2(link: mut<Link>, name: TypeName, first: Id<Type>, second: Id<Type>): Id<Type> {
    let inputs = new IdList<Type>();
    inputs.append(first);
    inputs.append(second);
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(name, run));
}

function runtime1(link: mut<Link>, name: RuntimeName, first: Id<Type>): Id<Type> {
    const binding = link.runtime(name);
    return typeOf1(link, binding, first);
}

function runtime2(link: mut<Link>, name: RuntimeName, first: Id<Type>, second: Id<Type>): Id<Type> {
    const binding = link.runtime(name);
    return typeOf2(link, binding, first, second);
}

// The type of a variable that is empty on some ways: one that knows whether something is in it, or one for which the plan knows it.
export function storeType(link: mut<Link>, inside: Id<Type>, keeps: boolean): Id<Type> {
    return runtime1(link, keeps ? runtimeKeep : runtimeSpace, inside);
}

// The origin of a loan: the wildcard, and in a struct its parameter.
export function origin(link: mut<Link>, change: boolean): Id<Type> {
    if (link.inside) return link.plain(change ? originChange : originRead);
    return link.plain(change ? intrinsicChange : intrinsicRead);
}

// Check the native type, including the arguments of a container or loan.
export function wildcard(link: Link, type: Id<Type>): boolean {
    return usesOrigin(link, type, false) || usesOrigin(link, type, true);
}

export function usesOrigin(link: Link, type: Id<Type>, change: boolean): boolean {
    const row = link.tree.types.at(type);
    const name = row.name;
    if (is<Intrinsic>(name) && name.name === (change ? intrinsicChange.name : intrinsicRead.name)) return true;
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (usesOrigin(link, link.tree.types.item(row.inputs, i), change)) return true;
    }
    return false;
}

export function pointerTo(link: mut<Link>, target: Id<Type>, change: boolean): Id<Type> {
    const from = origin(link, change);
    return typeOf2(link, intrinsicPointer, target, from);
}

// Whether the struct has a parameter for loans for reading, or for change.
export function readsLoans(link: Link, type: TypeId): boolean { return link.layout.reads(type); }

export function changesLoans(link: Link, type: TypeId): boolean { return link.layout.changes(type); }

function structType(link: mut<Link>, type: TypeId): Id<Type> {
    const binding = link.struct(type);
    return withOrigins(link, binding, type);
}

// §32.3.1. Generated wrappers have the same parameters as the payload.
function withOrigins(link: mut<Link>, binding: Id<Binding>, type: TypeId): Id<Type> {
    let inputs = new IdList<Type>();
    if (readsLoans(link, type)) {
        const reads = origin(link, false);
        inputs.append(reads);
    }
    if (changesLoans(link, type)) {
        const changes = origin(link, true);
        inputs.append(changes);
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(binding, run));
}

// The type of a value of the program where it is stored.
export function valueType(link: mut<Link>, type: TypeId): Id<Type> {
    if (link.gpu.device !== null) {
        const projected = link.gpu.forms.lookup(type.position, 0);
        if (projected !== null) return new Id<Type>(projected);
    }
    const known = link.knownType(type, formValue);
    if (known !== null) return known;
    const result = made(link, type);
    link.setType(type, formValue, result);
    return result;
}

// The type of an arm where a union stores it.
export function armType(link: mut<Link>, arm: TypeId): Id<Type> {
    const inside = valueType(link, arm);
    return link.layout.boxes.has(arm) ? runtime1(link, runtimeBox, inside) : inside;
}

// §13. Only a payload with a source end needs an owner for lost delivery.
export function workerResult(link: mut<Link>, type: TypeId): Id<Type> {
    const value = valueType(link, type);
    return link.layout.releasing.requiresPlan(type) ? runtime1(link, runtimeReturned, value) : value;
}

function made(link: mut<Link>, type: TypeId): Id<Type> {
    const carrier = link.program.types.carrier(type);
    if (carrier !== null) return carrierType(link, carrier);
    const name = typeName(link.program, type);
    if (name !== null) return is<RuntimeName>(name) ? link.runtimeType(name) : link.plain(name);
    const arm = onlyArm(link.program, type);
    if (arm !== null) {
        const inside = armType(link, arm);
        return typeOf1(link, intrinsicOptional, inside);
    }
    if (ownStruct(link.program, type)) return structType(link, type);
    if (foreignClassName(link.program, type) !== null) {
        const layout: borrow<ClassLayout | null> = link.program.classLayout(type);
        if (layout !== null && (layout.form.runtime ?? "") === "thread.handle") {
            const inner = link.program.types.argument(type, 0);
            const output = workerResult(link, inner);
            return runtime1(link, runtimeThread, output);
        }
        if (layout !== null && (layout.form.runtime ?? "") === "pointer.Pointer") {
            const element = link.program.types.argument(type, 0);
            const target = valueType(link, element);
            const from = link.plain(intrinsicUntracked);
            return typeOf2(link, intrinsicPointer, target, from);
        }
        const struct = link.names.functions.type(type.position);
        const binding = link.library(struct.module, struct.name);
        let inputs = new IdList<Type>();
        const count = link.program.types.argumentCount(type);
        for (let position: uint32 = 0; position < count; position += 1) {
            const argument = link.program.types.argument(type, position);
            const size = nativeCount(link.program, argument);
            inputs.append(size === null ? valueType(link, argument) : link.plain(new CountName(size)));
        }
        const run = link.tree.types.run(inputs);
        return link.tree.types.add(new Type(binding, run));
    }
    const kind = link.program.types.kind(type);
    return container(link, type, kind);
}

function container(link: mut<Link>, type: TypeId, kind: Kind): Id<Type> {
    if (kind.same(kindCallable) || kind.same(kindInterface)) return structType(link, type);
    if (kind.same(kindSequence)) {
        const binding = link.struct(type);
        return link.plain(binding);
    }
    if (kind.same(kindArray)) return arrayType(link, type);
    const first = link.program.types.argument(type, 0);
    const inside = valueType(link, first);
    if (kind.same(kindList)) return typeOf1(link, intrinsicList, inside);
    if (kind.same(kindMap)) {
        const second = link.program.types.argument(type, 1);
        const value = valueType(link, second);
        return runtime2(link, runtimeOrderedMap, inside, value);
    }
    if (kind.same(kindSet)) {
        const value = link.runtimeType(runtimePresent);
        return runtime2(link, runtimeOrderedMap, inside, value);
    }
    return resource(link, type, first, kind, inside);
}

function arrayType(link: mut<Link>, type: TypeId): Id<Type> {
    const element = link.program.types.argument(type, 0);
    const size = link.program.types.size(link.program.types.extent(type));
    if (size === null) throw new Error("An array without a number of elements");
    const count = link.plain(new CountName(size));
    // Mojo refuses a struct with an array of itself, also if the array has no element.
    const itself = size === 0 && link.layout.releasing.group(type) !== null;
    const inside = itself ? link.plain(intrinsicNoneType) : valueType(link, element);
    return typeOf2(link, intrinsicArray, inside, count);
}

// §22.4. Keep the type of the field independent of the caller's factory.
export function storedClaim(link: Link, payload: TypeId): boolean {
    return link.layout.releasing.requiresPlan(payload)
        && (link.layout.nativeShared(link.program, payload) || link.layout.sharedCell(link.program, payload));
}

export function slotBinding(link: mut<Link>, payload: TypeId): Id<Binding> {
    return link.common(concat("ExecutorSlot_", decimal(payload.position)));
}

export function slotType(link: mut<Link>, payload: TypeId): Id<Type> {
    const binding = slotBinding(link, payload);
    return withOrigins(link, binding, payload);
}

export function cellType(link: mut<Link>, payload: TypeId): Id<Type> {
    const name = link.common(concat("SharedCell_", decimal(payload.position)));
    return withOrigins(link, name, payload);
}

export function cellPointer(link: mut<Link>, payload: TypeId): Id<Type> {
    const cell = cellType(link, payload);
    const name = link.library("std.memory", "ArcPointer");
    return typeOf1(link, name, cell);
}

export function cellOwner(link: mut<Link>, payload: TypeId): Id<Type> {
    const name = link.common(concat("SharedOwner_", decimal(payload.position)));
    return withOrigins(link, name, payload);
}

export function releaseCellName(payload: TypeId): string { return concat("release_cell_", decimal(payload.position)); }
export function upgradeName(payload: TypeId): string { return concat("upgrade_cell_", decimal(payload.position)); }

export function atomicAddress(link: Link, payload: TypeId): boolean {
    const layout: borrow<ClassLayout | null> = link.program.classLayout(payload);
    const role = layout === null ? null : layout.form.runtime;
    return role !== null && role === "pointer.Pointer";
}

function resource(link: mut<Link>, type: TypeId, payload: TypeId, kind: Kind, inside: Id<Type>): Id<Type> {
    if (kind.same(kindShared) || kind.same(kindWeak)) {
        if (link.layout.nativeShared(link.program, payload)) {
            const name = kind.same(kindShared) ? link.library("std.memory", "ArcPointer")
                : link.library("std.memory.arc_pointer", "WeakPointer");
            return typeOf1(link, name, inside);
        }
        if (link.layout.sharedCell(link.program, payload)) {
            return kind.same(kindShared) ? cellOwner(link, payload) : cellPointer(link, payload);
        }
        const crosses = link.layout.threads.atomic(payload);
        const atomic = link.plain(new TruthName(crosses));
        return runtime2(link, kind.same(kindShared) ? runtimeShared : runtimeWeak, inside, atomic);
    }
    if (kind.same(kindAtomic)) {
        const atomic = link.layout.threads.exposed(type) ? link.library("std.atomic", "Atomic") : link.runtime(runtimeLocalAtomic);
        // Mojo changes only numbers in one step.
        const bits = link.program.types.kind(payload).same(kindBoolean);
        const cell = bits ? link.plain(intrinsicUInt8) : atomicAddress(link, payload) ? link.plain(intrinsicInt64) : inside;
        return typeOf1(link, atomic, cell);
    }
    if (kind.same(kindMutex) || kind.same(kindGuard)) {
        const exposed = link.layout.threads.gates.exposed(payload);
        const gate = link.plain(new TruthName(exposed));
        if (kind.same(kindMutex)) return runtime2(link, runtimeMutex, inside, gate);
        const name = link.runtime(runtimeGuard);
        let parameters = new IdList<Type>();
        parameters.append(inside);
        parameters.append(origin(link, false));
        parameters.append(gate);
        const run = link.tree.types.run(parameters);
        return link.tree.types.add(new Type(name, run));
    }
    if (kind.same(kindTask)) {
        if (link.names.functions.mixed) {
            const name = link.common("SubscriptionTask");
            return link.plain(name);
        }
        return runtime1(link, runtimeTask, inside);
    }
    if (kind.same(kindAsyncSequence)) return runtime1(link, runtimeAsyncSequence, inside);
    throw new Error("A type without a form in Mojo");
}

// The type of a loan everywhere except in an input.
export function loanType(link: mut<Link>, type: TypeId, change: boolean): Id<Type> {
    // A device pointer targets the projected value. Do not share its type with a loan from the host.
    if (link.gpu.device !== null && link.gpu.forms.lookup(type.position, 0) !== null) return lent(link, type, change);
    const known = link.knownType(type, change ? formChange : formRead);
    if (known !== null) return known;
    const result = lent(link, type, change);
    link.setType(type, change ? formChange : formRead, result);
    return result;
}

function lent(link: mut<Link>, type: TypeId, change: boolean): Id<Type> {
    const form = loanForm(link.program, type, change);
    if (form.same(loanValue)) return valueType(link, type);
    const from = origin(link, change);
    if (form.same(loanView)) {
        const item = link.program.types.argument(type, 0);
        const element = valueType(link, item);
        return typeOf2(link, intrinsicSpan, element, from);
    }
    const arm = onlyArm(link.program, type);
    if (form.same(loanMaybe) && arm !== null) {
        const inside = loanType(link, arm, false);
        return typeOf1(link, intrinsicOptional, inside);
    }
    if (form.same(loanUnion) || form.same(loanWide)) {
        const name = link.names.structs.at(type).readName;
        if (name !== null && link.gpu.device === null) {
            const binding = link.common(name);
            return typeOf1(link, binding, from);
        }
    }
    if (form.same(loanUnion)) return runtime1(link, runtimeUnionLoan, from);
    if (form.same(loanWide)) return runtime1(link, runtimeWideLoan, from);
    const target = valueType(link, type);
    return typeOf2(link, intrinsicPointer, target, from);
}

// The type of what is in a slot, a field, a capture or a result.
export function contentType(link: mut<Link>, type: TypeId, content: PassingMode): Id<Type> {
    if (content.owned() || link.gpu.registerRead(type, content)) return valueType(link, type);
    return loanType(link, type, content.mutable());
}

// How an input is passed.
export function inputForm(link: mut<Link>, type: TypeId, content: PassingMode): SignatureInput {
    if (content.owned()) return new SignatureInput(conventionOwn, valueType(link, type));
    if (link.gpu.registerRead(type, content)) return new SignatureInput(conventionRead, valueType(link, type));
    const change = content.mutable();
    const form = loanForm(link.program, type, change);
    if (form.whole || (!change && link.layout.loans.cell(type))) {
        // §30.4.1. A copy of the view is a read. Its referent stays with the caller.
        const view = !change && (form.same(loanUnion) || form.same(loanWide))
            && link.gpu.device === null && link.names.structs.at(type).readName !== null;
        return new SignatureInput(view ? conventionOwn : conventionRead, loanType(link, type, change));
    }
    let convention: Convention = change ? conventionChange : conventionRead;
    if (!change && link.layout.loans.keeps(type)) convention = conventionPlace;
    return new SignatureInput(convention, valueType(link, type));
}

export function loopInput(link: mut<Link>): SignatureInput {
    const executor = link.layout.selected.driver.executor;
    if (executor !== null) return new SignatureInput(conventionRead, valueType(link, executor));
    return new SignatureInput(conventionChange, link.runtimeType(runtimeLoop));
}

// Null for a function that gives nothing.
export function resultType(link: mut<Link>, type: TypeId, owned: boolean, change: boolean): Id<Type> | null {
    if (link.program.types.kind(type).same(kindVoid)) return null;
    return owned ? valueType(link, type) : loanType(link, type, change);
}

// The input that names one of several constructors.
export function whichType(link: mut<Link>, number: uint32): Id<Type> {
    const count = link.plain(new CountName(number));
    return runtime1(link, runtimeWhich, count);
}

// The loop of the thread as an input.
export function loopParameter(link: mut<Link>, inputs: mut<IdList<Parameter>>): ExpressionId {
    const binding = link.tree.bindings.add(new Binding("loop"));
    const form = loopInput(link);
    inputs.append(link.tree.parameters.add(new Parameter(form.convention, binding, form.type)));
    return reference(link.tree, binding);
}

// The type of the frame of a body as everything outside of it writes it: load_frame, or load_frame[ImmUnsafeAnyOrigin].
export function frameType(link: mut<Link>, body: uint32): Id<Type> {
    const position = link.names.frames.number(body, link.gpu.host) - 1;
    return frameTypeAt(link, position);
}

export function frameTypeAt(link: mut<Link>, position: uint32): Id<Type> {
    const binding = link.frameAt(position);
    return placedType(link, position, binding, false);
}

export function inputsType(link: mut<Link>, position: uint32): Id<Type> {
    const binding = link.inputsAt(position);
    return placedType(link, position, binding, true);
}

function placedType(link: mut<Link>, position: uint32, binding: Id<Binding>, unopened: boolean): Id<Type> {
    const body = link.names.frames.row(position).body;
    let inputs = new IdList<Type>();
    if (link.names.frames.origins.reading(body, unopened)) {
        const reads = origin(link, false);
        inputs.append(reads);
    }
    if (link.names.frames.origins.changing(body, unopened)) {
        const changes = origin(link, true);
        inputs.append(changes);
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(binding, run));
}
