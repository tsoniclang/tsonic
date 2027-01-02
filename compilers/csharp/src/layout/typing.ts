// The native type of every slot. This is the only file that spells a type. A parameter gives its name, a container and an
// application spell their parts first. So the closed type Row<string, uint> is Row<K, V> with the arguments put in.
import type { IdList } from "@base/identity/list";
import { type ClassLayout, Cleanup } from "@core/storage/layout";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Built, FromCaller, FromTerm, type Supplier, type Unreachable } from "@program/targets/needs/answers";
import type { Requirements } from "@program/targets/needs/carry";
import { NeedId, type Requirement, RequirementId, type Subject } from "@program/targets/needs/need";
import { optionalPayload } from "@program/types/type-contents";
import { rolePointer, roleSimdPacked } from "@source/facts";
import {
    kindApplication,
    kindArray,
    kindCallable,
    kindList,
    kindNever,
    kindNominal,
    kindRecord,
    kindSlice,
    kindString,
    kindUnion,
    kindVariable,
    kindVoid,
    produces,
    steps,
} from "@types/domains/domains";
import { type Carrier, carrierBlock, carrierUnsafeCell, carrierWord } from "@types/rows/carrier";
import type { TypeId } from "@types/rows/type-rows";
import type { ImplicitlyCopyable } from "@platform/core";
import { CallableForm, CallableInput, callableName } from "../tree/callable.js";
import { Type } from "../tree/type.js";
import { backedElement, nativeBlock, structOwner, wide } from "./backing.js";
import { carrierType, Element, wordPolicy } from "./carrier.js";
import {
    applied,
    clrHandle,
    inlineCount,
    inlineWidth,
    nativeHandle,
    opaqueValue,
    platformOwner,
    storedHandle,
    storedSlot,
} from "./class.js";
import {
    entered,
    services,
    type Source,
    sourceOf,
    subjectAt,
    suppliedField,
    termOf,
    typeArguments,
} from "./generic/arguments.js";
import type { GenericForm, Generics } from "./generic/classes.js";
import { type Members, withContract, withNothing, withSecond, withSignature } from "./generic/members.js";
import {
    Asked,
    Head,
    headField,
    headInput,
    HeadParameter,
    headStorage,
    headType,
    NativeParameter,
    unwritable,
} from "./generic/heads.js";
import { formNumber } from "./generic/supplies.js";
import { plainType, errorType, managedType, slotName } from "./spelling.js";
import { unionLoan } from "./loan.js";
import { className, qualified } from "./platform.js";
import { CallOrigin, payloadOf, Scopes, Use, Written } from "./scopes.js";
import { fits, type Shapes } from "./size.js";
import { nullablePayload, tagged } from "./union.js";

function known(type: TypeId): Written {
    return new Written(type, 0);
}

function part(program: Program, written: Written, position: uint32): Written {
    return written.part(program.types.argument(written.type, position));
}

// The type of a slot of a closed type.
export function armType(shapes: Shapes, type: TypeId): Type {
    let scopes = new Scopes(null);
    return slotType(shapes, scopes, known(type));
}

// The type of an element of a closed type.
export function closedItem(shapes: Shapes, type: TypeId): Type {
    let scopes = new Scopes(null);
    return itemType(shapes, scopes, known(type));
}

export function closedCallable(shapes: Shapes, type: TypeId): CallableForm {
    let scopes = new Scopes(null);
    return callableForm(shapes, scopes, known(type));
}

export function slotType(shapes: Shapes, scopes: mut<Scopes>, written: Written): Type {
    return placed(spelled(shapes, scopes, written), written);
}

function placed(spelling: Type, written: Written): Type {
    let type = spelling;
    type.term = written.type.position;
    type.scope = written.scope;
    return type;
}

// A parameter of the written definition, or the one that stands for a type which C# cannot write. The one body ends and
// copies its values through the policy.
function parameterType(shapes: Shapes, parameter: NativeParameter): Type {
    let type = new Type(parameter.name);
    type.variable = true;
    type.called = !parameter.plain;
    type.itemRelease = parameter.policy;
    // Nothing ends or copies the values of a parameter without a policy.
    type.retained = !parameter.policy.isEmpty() && !parameter.plain;
    type.interior = shapes.table.interiors.contains(parameter.term.position);
    return type;
}

function spelled(shapes: Shapes, scopes: mut<Scopes>, written: Written): Type {
    const program: borrow<Program> = shapes.program;
    if (written.open(program)) {
        const parameter = scopes.parameter(program, shapes.table.generics.heads, written);
        if (parameter !== null) {
            let type = parameterType(shapes, parameter);
            if (program.types.kind(written.type).same(kindArray)) {
                type.fixedRows = true;
                type.viewItem = slotName(itemType(shapes, scopes, part(program, written, 0)));
            }
            return type;
        }
        const actual = scopes.actual(program, written) ?? fieldActual(shapes, scopes, written);
        if (actual !== null) {
            let type = itemType(shapes, scopes, actual);
            type.argument = true;
            return type;
        }
    }
    const type = written.type;
    const sample = shapes.sample(type);
    if (platformOwner(program, sample)) {
        return foreignWritten(shapes, scopes, written);
    }
    const optional = optionalType(shapes, scopes, written, false);
    if (optional !== null) {
        return optional;
    }
    const kind = program.types.kind(type);
    if (kind.same(kindCallable)) {
        return callableType(shapes, scopes, written);
    }
    const plain = plainBinding(shapes, written);
    if (plain !== null) {
        return plain;
    }
    const carrier = program.types.carrier(type);
    if (carrier !== null) {
        let value = carrierWritten(shapes, scopes, carrier, written.part(carrier.element));
        value.wordPolicy =
            value.atomicWord && written.open(program) ? scopes.policy(shapes.table.generics.heads, written) : "";
        return value;
    }
    return (
        handleWritten(shapes, scopes, written) ??
        taskWritten(shapes, scopes, written) ??
        sequenceStorage(shapes, scopes, written, false) ??
        aggregateWritten(shapes, scopes, written)
    );
}

// A T[N], an F<T> or an atomic word of T in the scope of an application. C# cannot write it, so the application gives it.
function fieldActual(shapes: Shapes, scopes: mut<Scopes>, written: Written): Written | null {
    if (written.scope === 0 || !unwritable(shapes.program, written.type)) {
        return null;
    }
    const actual = suppliedField(shapes, scopes, written);
    if (actual === null) {
        throw new Error("An application without its type for a field");
    }
    return actual;
}

// The same value as the written definition names it, also where the type is a field F<T> of an application.
export function named(shapes: Shapes, scopes: mut<Scopes>, written: Written): Written {
    let value = scopes.resolved(shapes.program, written);
    for (;;) {
        const actual = fieldActual(shapes, scopes, value);
        if (actual === null) {
            return value;
        }
        value = scopes.resolved(shapes.program, actual);
    }
}

// A function value is an object of a class that derives from the class of its type: Function<uint, string>. The parts are
// written as the elements of a container are, so that a caller which knows only T names the same class.
function callableType(shapes: Shapes, scopes: mut<Scopes>, written: Written): Type {
    const form = callableForm(shapes, scopes, written);
    const open = written.open(shapes.program);
    let result = new Type(form.keyword());
    result.binding = true;
    result.callable = true;
    // A body for several applications ends the function. A function without captures has nothing to end then.
    result.retained = open || nativeBlock(shapes, written.type);
    result.called = open || shapes.selected.facts.needsExecutorRelease(written.type);
    if (result.retained) {
        result.itemRelease = `CallableItems<${result.keyword}>`;
    }
    for (const input of form.inputs) {
        result.include(input.type);
    }
    result.include(form.output);
    return result;
}

// Whether a value of the type can hold a loan. A bare U holds none here: map(items, f) has the same function type as the
// functions for numbers and texts that it gets.
function mayHoldLoan(shapes: Shapes, type: TypeId): boolean {
    const program: borrow<Program> = shapes.program;
    if (!program.types.open(type)) {
        return shapes.selected.facts.contents.containsLoan(type);
    }
    const form: borrow<GenericForm | null> = shapes.table.generics.form(type);
    if (form !== null && !program.types.open(form.type)) {
        return shapes.selected.facts.contents.containsLoan(form.type);
    }
    const union = program.types.kind(type).same(kindUnion);
    const count = union
        ? program.types.memberCount(type)
        : applied(program, type)
          ? program.types.argumentCount(type)
          : 0;
    for (let i: uint32 = 0; i < count; i += 1) {
        if (mayHoldLoan(shapes, union ? program.types.member(type, i) : program.types.argument(type, i))) {
            return true;
        }
    }
    return false;
}

export function callableForm(shapes: Shapes, scopes: mut<Scopes>, written: Written): CallableForm {
    const program: borrow<Program> = shapes.program;
    const type = written.type;
    const origins = program.types.resultBinding(type);
    const keeps = origins.access.value() && mayHoldLoan(shapes, program.types.resultType(type));
    let inputs: CallableInput[] = [];
    let forms: string[] = [];
    for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
        let item = itemType(shapes, scopes, written.part(program.types.parameterType(type, i)));
        item.argument = true;
        const access = program.types.parameterAccess(type, i);
        item.writableView = item.view && access.mutable();
        const form =
            access.owned() || item.writableView
                ? "value"
                : keeps && origins.namesInput(false, i) && !item.view
                  ? "loan"
                  : access.mutable()
                    ? "ref"
                    : "in";
        inputs.push(new CallableInput(item, form));
        forms.push(form);
    }
    const output = written.part(program.types.resultType(type));
    const kind = program.types.kind(output.type);
    let result = "void";
    let item = new Type("void");
    if (!kind.same(kindVoid) && !kind.same(kindNever)) {
        item = itemType(shapes, scopes, output);
        item.argument = true;
        result = "value";
        if (!origins.access.value()) {
            const payload = payloadOf(program, output);
            if (payload !== null) {
                item = itemType(shapes, scopes, payload);
                result = "optional";
            } else if (tagged(program, output.type)) {
                item = unionLoan(item);
            } else if (item.callable || item.binding) {
                item.argument = false;
                item.borrowed = true;
            } else if (!item.view) {
                result = origins.access.read() ? "read" : "change";
            }
        }
    }
    const name = callableName(forms, result);
    return new CallableForm(`${name} ${forms.len()}`, move(inputs), item, result);
}

// Use the selected closed payloads for interface values.
// An imported delegate without a closed construction can still own a target.
export function plainBinding(shapes: Shapes, written: Written): Type | null {
    let value = plainType(shapes.program.types.storageKind(written.type));
    if (value !== null && value.binding) {
        value.retained = written.open(shapes.program) || nativeBlock(shapes, written.type);
    }
    return value;
}

// A number, a string and a handle have a nullable form of C#. Every other `T | null` is Maybe<T>, and so is that of a
// parameter and of every type argument, so that List<Maybe<V>> is the same type inside and outside of its class.
function optionalType(shapes: Shapes, scopes: mut<Scopes>, written: Written, argument: boolean): Type | null {
    const program: borrow<Program> = shapes.program;
    const payload = payloadOf(program, written);
    if (payload === null) {
        return null;
    }
    const nullable = argument || written.open(program) ? null : nullablePayload(program, written.type);
    const inside = itemType(shapes, scopes, payload);
    const name = slotName(inside);
    if (nullable !== null) {
        let result = new Type(name + "?");
        result.nullableReference =
            program.types.kind(nullable).same(kindString) ||
            clrHandle(program, nullable) ||
            storedHandle(program, nullable);
        return result;
    }
    let result = new Type(`global::Tsonic.Runtime.Maybe<${name}>`);
    result.optional = true;
    result.optionalBinding = inside.binding;
    result.nestedOptional = inside.optional || inside.union;
    result.called =
        inside.called || (!payload.open(program) && shapes.selected.facts.needsExecutorRelease(payload.type));
    result.retained = inside.storage();
    result.moveOnly = !inside.copyMethod();
    result.interior = inside.interior;
    // No body ends or copies the values of a parameter without a policy, with or without null.
    if (!inside.variable || !inside.itemRelease.isEmpty()) {
        result.itemRelease = `MaybeItems<${name}, ${itemPolicy(shapes, inside)}>`;
    }
    result.policy = inside.policy;
    result.viewItem = name;
    result.include(inside);
    return result;
}

export function handleValue(shapes: Shapes, type: TypeId): Type | null {
    let scopes = new Scopes(null);
    return handleWritten(shapes, scopes, known(type));
}

function handleWritten(shapes: Shapes, scopes: mut<Scopes>, written: Written): Type | null {
    const program: borrow<Program> = shapes.program;
    const id = written.type;
    // What the declaration says is the same for every application. Only the arguments come from this one.
    const sample = shapes.sample(id);
    if (clrHandle(program, sample)) {
        return managedType();
    }
    const stored = storedHandle(program, sample);
    if (stored || opaqueValue(program, sample)) {
        const row: borrow<ClassLayout | null> = program.classLayout(sample);
        if (row === null) {
            return null;
        }
        const key = row.form.external;
        const external = key === null ? null : shapes.declarations.get(key);
        let name = "";
        if (external !== null) {
            const path = qualified(external.split("\u0060")[0]);
            if (path === null) {
                return null;
            }
            name = "global::" + path;
        } else {
            const home = shapes.owners.get(program.site(row.origin).module.position);
            if (home === null) {
                return null;
            }
            name = `${home}.${className(row.name)}`;
        }
        let args: string[] = [];
        let parts: Type[] = [];
        for (let i: uint32 = 0; i < program.types.argumentCount(id); i += 1) {
            const item = element(shapes, scopes, part(program, written, i));
            if (
                item === null ||
                item.view ||
                (item.storage() && !item.variable && (!stored || !storedSlot(program, sample, i))) ||
                item.keyword === "void"
            ) {
                return null;
            }
            args.push(slotName(item));
            parts.push(item);
        }
        let result = new Type(args.len() === 0 ? name : name + "<" + args.join(", ") + ">");
        for (const item of parts) {
            result.include(item);
        }
        return result;
    }
    const count = inlineCount(program, sample) === null ? null : inlineWidth(program, id);
    if (count === null && (!nativeHandle(program, sample) || program.types.argumentCount(id) !== 1)) {
        return null;
    }
    const row: borrow<ClassLayout | null> = program.classLayout(sample);
    if (row === null) {
        return null;
    }
    const arg = program.types.argument(id, 0);
    const item = element(shapes, scopes, part(program, written, 0));
    if (roleSimdPacked.same(row.form.runtime) && count !== null && item !== null && program.types.kind(arg).numeric()) {
        // The lanes of an element in raw memory lie in its bytes.
        const inline = shapes.table.addressed.inline.contains(id.position) || fits(shapes, arg, count);
        const name = inline ? `V${count}<${item.keyword}>` : `global::System.ReadOnlyMemory<${item.keyword}>`;
        let packed = new Type(name);
        packed.inlineStorage = inline ? name : "";
        packed.viewItem = item.keyword;
        packed.include(item);
        return packed;
    }
    if (rolePointer.same(row.form.runtime) && item !== null) {
        return new Type(`RawAddress<${slotName(item)}>`);
    }
    if (
        item === null ||
        (item.storage() && !item.variable && !backedElement(program, arg, item)) ||
        item.view ||
        item.keyword === "void" ||
        (!program.types.open(arg) && is<Cleanup>(program.cleanup(arg)))
    ) {
        return null;
    }
    const home = shapes.owners.get(program.site(row.origin).module.position);
    if (home === null) {
        return null;
    }
    const storage = count === null ? "" : wide(shapes, id) ? `, ${item.keyword}[]` : `, V${count}<${item.keyword}>`;
    let result = new Type(`${home}.${className(row.name)}<${item.keyword}${storage}>`);
    result.retained = wide(shapes, id);
    result.interior = count !== null && !result.retained && item.interior;
    result.include(item);
    return result;
}

function structName(shapes: Shapes, scopes: mut<Scopes>, written: Written): string {
    const program: borrow<Program> = shapes.program;
    const row: borrow<ClassLayout | null> = program.classLayout(shapes.sample(written.type));
    const key = row === null ? null : row.form.external;
    const linked = key === null ? null : shapes.declarations.get(key);
    const path = linked === null ? null : qualified(linked.split("\u0060")[0]);
    if (path === null) {
        throw new Error("A struct owner without its CLR name");
    }
    let args: string[] = [];
    for (let i: uint32 = 0; i < program.types.argumentCount(written.type); i += 1) {
        const item = element(shapes, scopes, part(program, written, i));
        if (item === null) {
            throw new Error("A struct owner needs arguments with a native form");
        }
        args.push(slotName(item));
    }
    return "global::" + path + (args.len() === 0 ? "" : "<" + args.join(", ") + ">");
}

export function foreignType(shapes: Shapes, type: TypeId): Type {
    let scopes = new Scopes(null);
    return foreignWritten(shapes, scopes, known(type));
}

function foreignWritten(shapes: Shapes, scopes: mut<Scopes>, written: Written): Type {
    const inline = structOwner(shapes, shapes.sample(written.type));
    let type = new Type(
        inline
            ? `global::Tsonic.Runtime.ForeignValue<${structName(shapes, scopes, written)}>`
            : "global::Tsonic.Runtime.Foreign",
    );
    type.foreignValue = inline;
    type.foreignObject = !inline;
    type.moveOnly = true;
    type.retained = true;
    return type;
}

export function carrierValue(shapes: Shapes, row: Carrier): Type {
    let scopes = new Scopes(null);
    return carrierWritten(shapes, scopes, row, known(row.element));
}

function carrierWritten(shapes: Shapes, scopes: mut<Scopes>, row: Carrier, written: Written): Type {
    const program: borrow<Program> = shapes.program;
    const id = row.element;
    const item = itemType(shapes, scopes, written);
    const layout = program.classLayout(shapes.sample(id));
    const pointer = layout !== null && rolePointer.same(layout.form.runtime);
    const name = slotName(item);
    const inside = new Element(
        id,
        program.types.kind(id),
        name,
        pointer,
        pointer && !shapes.table.addressed.origin.isEmpty(),
    );
    let value = new Type(carrierType(row, inside));
    value.moveOnly = true;
    value.memoryBlock = row.kind.same(carrierBlock);
    value.cellPlace = row.kind.same(carrierUnsafeCell);
    value.atomicWord = row.kind.same(carrierWord);
    value.interior = !carrierBlock.same(row.kind);
    value.viewItem = name;
    value.include(item);
    return value;
}

// The type of an element, with the policy that its container needs.
export function itemType(shapes: Shapes, scopes: mut<Scopes>, written: Written): Type {
    const program: borrow<Program> = shapes.program;
    const type = written.type;
    const kind = program.types.storageKind(type);
    if (kind.same(kindNever)) {
        return new Type("byte");
    }
    if (kind.same(kindVoid)) {
        return new Type("global::Tsonic.Runtime.Unit");
    }
    let item = slotType(shapes, scopes, written);
    if (item.nullable()) {
        const optional = optionalType(shapes, scopes, written, true);
        return optional === null ? item : placed(optional, written);
    }
    // A parameter of an application got the type and the policy of what stands for it.
    if (item.argument && written.open(program)) {
        return item;
    }
    if (item.variable || item.optional || item.callable || shapes.table.generics.form(type) !== null) {
        return item;
    }
    // A generic function reaches the elements of a list of fixed length through its policy.
    if (kind.same(kindArray)) {
        const element = itemType(shapes, scopes, part(program, written, 0));
        const own = `${slotName(element)}, `;
        const storage = item.inlineStorage;
        const policy = itemPolicy(shapes, element);
        item.itemRelease = storage.isEmpty()
            ? `FixedBlock<${own}${policy}>`
            : item.keyword.startsWith("Owned")
              ? `FixedOwned<${own}${storage}, ${policy}>`
              : `FixedPlain<${own}${storage}>`;
        return item;
    }
    // A generic class operates on its atomic word through the policy.
    const carrier = program.types.carrier(type);
    if (item.atomicWord && carrier !== null) {
        const inside = program.types.kind(carrier.element);
        item.itemRelease = written.open(program) ? item.wordPolicy : wordPolicy(inside, item.viewItem);
        return item;
    }
    // The list of the runtime copies and ends its own elements. A task and a sequence end themselves.
    if ((item.block && item.inlineStorage.isEmpty()) || produces(kind)) {
        item.itemRelease = `StoredItems<${slotName(item)}>`;
        return item;
    }
    if (
        wide(shapes, type) ||
        item.block ||
        !item.copyMethod() ||
        (plainType(kind) === null && is<Cleanup>(program.cleanup(type)))
    ) {
        item.policy = type.position;
    }
    return item;
}

// Null for a type without a native form in C#.
function element(shapes: Shapes, scopes: mut<Scopes>, written: Written): Type | null {
    const program: borrow<Program> = shapes.program;
    const kind = program.types.storageKind(written.type);
    if (
        plainType(kind) === null &&
        !kind.same(kindUnion) &&
        !kind.same(kindVariable) &&
        !kind.same(kindApplication) &&
        !kind.same(kindRecord) &&
        !kind.same(kindNominal) &&
        !kind.library()
    ) {
        return null;
    }
    return itemType(shapes, scopes, written);
}

// The policy that copies and ends the values of a type.
export function itemPolicy(shapes: Shapes, item: Type): string {
    if (item.variable && item.itemRelease.isEmpty()) {
        throw new Error("A parameter without a policy in a container");
    }
    if (!item.itemRelease.isEmpty()) {
        return item.itemRelease;
    }
    const name = slotName(item);
    const id = item.policy;
    if (id !== null) {
        return `CompilerServices.Release${shapes.table.endNames[id]}`;
    }
    return item.storage() ? `StoredItems<${name}>` : `PlainItems<${name}>`;
}

// The type and the policy of one element, for a container that ends it.
export function elementEnd(shapes: Shapes, item: Type): string {
    return `${slotName(item)}, ${itemPolicy(shapes, item)}`;
}

// The same if the end of an element needs the caller, and empty if it does not.
function callerEnd(shapes: Shapes, item: Type, type: TypeId): string {
    const own = produces(shapes.program.types.kind(type)) || shapes.program.types.open(type);
    const called = item.called || (!own && shapes.selected.facts.needsExecutorRelease(type));
    return called && item.storage() ? elementEnd(shapes, item) : "";
}

export function taskType(shapes: Shapes, type: TypeId): Type | null {
    let scopes = new Scopes(null);
    return taskWritten(shapes, scopes, known(type));
}

function taskWritten(shapes: Shapes, scopes: mut<Scopes>, written: Written): Type | null {
    const program: borrow<Program> = shapes.program;
    const kind = program.types.kind(written.type);
    if (!produces(kind)) {
        return null;
    }
    const inner = part(program, written, 0);
    return steps(kind)
        ? sequenceWork(shapes, scopes, inner)
        : workType(shapes, scopes, inner, new WorkForm("Job", "Execution"));
}

// The owner of a task and the class that runs it. An owner without one runs elsewhere.
export class WorkForm {
    readonly owner: string;
    readonly runner: string;

    constructor(owner: string, runner: string) {
        this.owner = owner;
        this.runner = runner;
    }
}

// LLD 5a. Use exactly the task payload policy for the dedicated owner.
export function workType(shapes: Shapes, scopes: mut<Scopes>, inner: Written, form: WorkForm): Type {
    const item = itemType(shapes, scopes, inner);
    const args = `${slotName(item)}, ${itemPolicy(shapes, item)}`;
    let result = new Type(`${form.owner}<${args}>`);
    result.runner = form.runner.isEmpty() ? "" : `${form.runner}<${args}>`;
    return producing(shapes, result, item, inner.type);
}

function sequenceWork(shapes: Shapes, scopes: mut<Scopes>, inner: Written): Type {
    const item = itemType(shapes, scopes, inner);
    const payload = slotName(item);
    const release = itemPolicy(shapes, item);
    let result = new Type(`Cursor<${payload}>`);
    result.runner = `Producer<${payload}, ${release}>`;
    result.item = payload;
    result.itemPolicy = release;
    return producing(shapes, result, item, inner.type);
}

function producing(shapes: Shapes, type: Type, item: Type, inner: TypeId): Type {
    let result = type;
    result.policy = item.policy;
    result.elementEnd = callerEnd(shapes, item, inner);
    result.retained = true;
    result.moveOnly = true;
    result.include(item);
    return result;
}

export function sequenceType(shapes: Shapes, type: TypeId): Type | null {
    let scopes = new Scopes(null);
    return sequenceStorage(shapes, scopes, known(type), false);
}

export function sequenceBlock(shapes: Shapes, type: TypeId): Type | null {
    let scopes = new Scopes(null);
    return sequenceStorage(shapes, scopes, known(type), true);
}

// An imported array owns a backing block until the public call returns.
function sequenceStorage(shapes: Shapes, scopes: mut<Scopes>, written: Written, backing: boolean): Type | null {
    const program: borrow<Program> = shapes.program;
    const type = written.type;
    const kind = program.types.kind(type);
    if (!kind.same(kindArray) && !kind.same(kindList) && !kind.same(kindSlice)) {
        return null;
    }
    const inner = program.types.argument(type, 0);
    const open = program.types.open(type);
    const item = itemType(shapes, scopes, part(program, written, 0));
    const name = slotName(item);
    const view = kind.same(kindSlice) && !backing;
    const count = kind.same(kindArray) ? program.types.size(program.types.extent(type)) : null;
    const storage =
        count !== null &&
        shapes.table.placement.at(type.position) === 0 &&
        (shapes.table.addressed.inline.contains(type.position) || fits(shapes, inner, count))
            ? `V${count}<${name}>`
            : "";
    const tracked =
        (!open && (shapes.selected.facts.hasDuty(inner) || shapes.table.platformEnd.at(inner.position) !== 0)) ||
        (item.storage() && (item.inlineStorage.isEmpty() || item.ownsElements()));
    const block = storage.isEmpty()
        ? `ListBlock<${name}, ${itemPolicy(shapes, item)}>`
        : count !== null && count !== 0 && tracked
          ? `OwnedFixed<${name}, ${storage}, ${itemPolicy(shapes, item)}>`
          : `Fixed<${name}, ${storage}>`;
    let result = new Type(view ? `Slice<${name}>` : block);
    result.inlineStorage = storage;
    result.interior = !storage.isEmpty() && item.interior;
    result.emptyArray = count !== null && count === 0;
    result.policy = item.policy;
    result.include(item);
    result.retainedElement = item.storage();
    result.elementEnd = callerEnd(shapes, item, inner);
    result.block = !view;
    result.view = view;
    result.viewItem = name;
    return result;
}

// The struct of a class, a record or a union. Its flags come from the closed type, its name from the declaration.
export function aggregateType(shapes: Shapes, type: TypeId): Type {
    let scopes = new Scopes(null);
    return aggregateWritten(shapes, scopes, known(type));
}

// What the struct of a closed type is, without the C# name of this application.
export function structType(shapes: Shapes, type: TypeId): Type {
    const form: borrow<GenericForm | null> = shapes.table.generics.form(type);
    const index = shapes.table.indices.at(type.position);
    if (index === 0 && form === null) {
        throw new Error("Expected a closed aggregate layout");
    }
    return index === 0 && form !== null ? form.flags : shapes.table.aggregates[index - 1];
}

function aggregateWritten(shapes: Shapes, scopes: mut<Scopes>, written: Written): Type {
    const form: borrow<GenericForm | null> = shapes.table.generics.form(written.type);
    if (form === null) {
        const index = shapes.table.indices.at(written.type.position);
        if (index === 0) {
            throw new Error("Expected a closed aggregate layout");
        }
        return shapes.table.aggregates[index - 1];
    }
    let types: Type[] = [];
    const scope = entered(shapes, scopes, written);
    const names = argumentNames(shapes, scopes, shapes.table.generics.head(form), scope, types);
    const args = names.len() === 0 ? "" : "<" + names.join(", ") + ">";
    const index = shapes.table.indices.at(written.type.position);
    return withTypes(index === 0 ? form.flags : shapes.table.aggregates[index - 1], form.stem + args, types);
}

// Map<K, V, KItems, VItems>, as the struct itself and the answers that it gives write it.
export function declaredType(shapes: Shapes, form: GenericForm): Type {
    const none: Type[] = [];
    return withTypes(form.flags, shapes.table.generics.definition(form), none);
}

function withTypes(flags: Type, name: string, types: Type[]): Type {
    let result = flags.named(name);
    for (const item of types) {
        result.include(item);
    }
    if (result.storage()) {
        result.itemRelease = `${result.indirect ? "OwnedItems" : "StoredItems"}<${result.keyword}>`;
    }
    return result;
}

// The arguments for one head. `types` gets the types among them, since the name of the whole depends on them.
export function argumentNames(
    shapes: Shapes,
    scopes: mut<Scopes>,
    head: Head,
    scope: uint32,
    types: mut<Type[]>,
): string[] {
    const generics: borrow<Generics> = shapes.table.generics;
    let names: string[] = [];
    for (const row of head.rows) {
        if (row.form === headInput) {
            continue;
        }
        const use: borrow<Use> = scopes.use(scope);
        if (row.form === headType || row.requirements.len() === 0) {
            const actual = use.types.of(row.subject);
            names.push(typeArgument(shapes, scopes, row, actual, types));
            continue;
        }
        const source = sourceOf(generics, scopes, use.supplier(generics, row.requirements[0]), use.scope);
        names.push(suppliedArgument(shapes, scopes, row, source, types));
    }
    return move(names);
}

// The type for K, or the policy of its values.
function typeArgument(
    shapes: Shapes,
    scopes: mut<Scopes>,
    row: HeadParameter,
    actual: Written | null,
    types: mut<Type[]>,
): string {
    if (actual === null) {
        throw new Error("An application without an argument for a parameter");
    }
    const item = itemType(shapes, scopes, actual);
    if (row.form !== headType) {
        return itemPolicy(shapes, item);
    }
    types.push(item);
    return slotName(item);
}

function suppliedArgument(
    shapes: Shapes,
    scopes: mut<Scopes>,
    row: HeadParameter,
    source: Source,
    types: mut<Type[]>,
): string {
    if (row.form === headField) {
        const term = termOf(shapes, scopes, source);
        const item = itemType(shapes, scopes, term);
        types.push(item);
        return slotName(item);
    }
    return row.form === headStorage ? storageName(shapes, scopes, source) : memberName(shapes, scopes, row, source);
}

// The parameter of the written definition that holds what its caller gave.
function callerName(shapes: Shapes, scopes: Scopes, requirement: RequirementId): string {
    const row = scopes.answering(shapes.table.generics.heads, requirement);
    if (row === null || row.form === headType) {
        throw new Error("A call hands on a requirement that its own definition does not take");
    }
    return row.name;
}

// KItems, StoredItems<Row> or MaybeItems<K, KItems>: the policy that belongs to the type.
function storageName(shapes: Shapes, scopes: mut<Scopes>, source: Source): string {
    const supplier: borrow<Supplier> = source.supplier;
    if (is<FromCaller>(supplier)) {
        const term = termOf(shapes, scopes, source);
        const item = itemType(shapes, scopes, term);
        return item.fixedRows ? item.itemRelease : callerName(shapes, scopes, supplier.requirement);
    }
    const term = termOf(shapes, scopes, source);
    return itemPolicy(shapes, itemType(shapes, scopes, term));
}

// The struct that answers one member, or the struct with a number.
function memberName(shapes: Shapes, scopes: mut<Scopes>, row: HeadParameter, source: Source): string {
    const generics: borrow<Generics> = shapes.table.generics;
    const supplier: borrow<Supplier> = source.supplier;
    const need = generics.asked.requirements.at(row.requirements[0]).need;
    if (is<FromCaller>(supplier)) {
        return callerName(shapes, scopes, supplier.requirement);
    }
    if (is<FromTerm>(supplier)) {
        return services(generics.policies.closed(generics.asked, supplier.term, need, supplier.contract).name);
    }
    if (is<Unreachable>(supplier)) {
        const term = subjectAt(shapes, scopes, supplier.subject, source.scope);
        const item = itemType(shapes, scopes, term);
        let names: string[] = [slotName(item)];
        for (const part of memberNames(shapes, scopes, new AskedOf(need, supplier.contract), source.scope)) {
            names.push(part);
        }
        return `${services(generics.policies.excluded(generics.asked, need).name)}<${names.join(", ")}>`;
    }
    return builtName(shapes, scopes, supplier, need, source.scope);
}

// HashBox<K, KItems, KHash>, SameMaybe<T, TSame>, Less1<N>
function builtName(shapes: Shapes, scopes: mut<Scopes>, built: Built, need: NeedId, scope: uint32): string {
    const program: borrow<Program> = shapes.program;
    const generics: borrow<Generics> = shapes.table.generics;
    const asked: borrow<Asked> = generics.asked;
    const term = asked.requirements.terms().term(built.subject);
    const policy = generics.policies.built(program, shapes.table.definitions, asked, term, need);
    const name = services(policy.name);
    let names: string[] = [];
    if (built.form === formNumber) {
        for (let i: uint32 = 0; i < rowCount(built.parts); i += 1) {
            names.push(partName(shapes, scopes, rowAt(built.parts, i), need, scope));
        }
        return `${name}<${names.join(", ")}>`;
    }
    const written = subjectAt(shapes, scopes, built.subject, scope);
    const payload = optionalPayload(program, term);
    if (payload !== null) {
        names.push(slotName(itemType(shapes, scopes, written.part(payload))));
        names.push(partName(shapes, scopes, rowAt(built.parts, 0), need, scope));
        return `${name}<${names.join(", ")}>`;
    }
    const owner = policy.owner;
    const form: borrow<GenericForm | null> = generics.form(term);
    if (owner === null || form === null) {
        throw new Error("A struct with parameters without a declaration");
    }
    let types: Type[] = [];
    const actuals = typeArguments(shapes, written);
    const order = asked.requirements.of(owner);
    for (const row of generics.head(form).rows) {
        if (row.form === headInput) {
            continue;
        }
        if (row.form === headType || row.requirements.len() === 0) {
            names.push(typeArgument(shapes, scopes, row, actuals.of(row.subject), types));
            continue;
        }
        const at = positionIn(order, row.requirements[0]);
        const source = sourceOf(generics, scopes, rowAt(built.parts, at), scope);
        names.push(suppliedArgument(shapes, scopes, row, source, types));
    }
    return names.len() === 0 ? name : `${name}<${names.join(", ")}>`;
}

function positionIn(order: IdList<Requirement>, id: RequirementId): uint32 {
    for (let i: uint32 = 0; i < order.count(); i += 1) {
        if (order.at(i).position === id.position) {
            return i;
        }
    }
    throw new Error("A requirement of another declaration");
}

function partName(shapes: Shapes, scopes: mut<Scopes>, part: Supplier, need: NeedId, scope: uint32): string {
    const source = sourceOf(shapes.table.generics, scopes, part, scope);
    const supplier: borrow<Supplier> = source.supplier;
    if (is<FromCaller>(supplier)) {
        return callerName(shapes, scopes, supplier.requirement);
    }
    if (is<FromTerm>(supplier)) {
        const generics: borrow<Generics> = shapes.table.generics;
        return services(generics.policies.closed(generics.asked, supplier.term, need, supplier.contract).name);
    }
    if (is<Unreachable>(supplier)) {
        throw new Error("A part of a struct is always reached");
    }
    return builtName(shapes, scopes, supplier, need, source.scope);
}

// The policy for an operation on a composed term of the written definition: SameMaybe<T, TSame>.
export function operationPolicy(shapes: Shapes, scopes: mut<Scopes>, asked: CallOrigin): string {
    const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
    const suppliers = requirements.supply(asked.body, asked.need, asked.site);
    return partName(shapes, scopes, rowAt(suppliers, 0), asked.need, 0);
}

// A question with the interface, the signature or the second type that one use of it has.
export class AskedOf implements ImplicitlyCopyable {
    readonly need: NeedId;
    readonly contract: Subject | null;

    constructor(need: NeedId, contract: Subject | null) {
        this.need = need;
        this.contract = contract;
    }
}

// The K and V of Rule<K, V>, the inputs and the result of a signature, or the second type of an operation.
export function memberTypes(shapes: Shapes, scopes: mut<Scopes>, asked: AskedOf, scope: uint32): Type[] {
    const program: borrow<Program> = shapes.program;
    const members: borrow<Members> = shapes.table.generics.asked.members;
    const number = members.number(asked.need);
    const form = number === null ? withNothing : members.at(number).types;
    const contract = asked.contract;
    let result: Type[] = [];
    if (contract !== null && (form === withSecond || form === withSignature)) {
        const written = subjectAt(shapes, scopes, contract, scope);
        if (form === withSecond) {
            result.push(itemType(shapes, scopes, written));
            return move(result);
        }
        if (form === withSignature) {
            for (let i: uint32 = 0; i < program.types.parameterCount(written.type); i += 1) {
                result.push(itemType(shapes, scopes, written.part(program.types.parameterType(written.type, i))));
            }
            const given = program.types.resultType(written.type);
            if (!program.types.kind(given).same(kindVoid)) {
                result.push(itemType(shapes, scopes, written.part(given)));
            }
            return move(result);
        }
    }
    return move(result);
}

// What stands in the interface of a member after the type that answers: K, V, VItems of TakeItems<R, K, V, VItems>.
export function memberNames(shapes: Shapes, scopes: mut<Scopes>, asked: AskedOf, scope: uint32): string[] {
    const generics: borrow<Generics> = shapes.table.generics;
    const number = generics.asked.members.number(asked.need);
    const contract = asked.contract;
    if (number === null || contract === null || generics.asked.members.at(number).types !== withContract) {
        let names: string[] = [];
        for (const type of memberTypes(shapes, scopes, asked, scope)) {
            names.push(slotName(type));
        }
        return move(names);
    }
    const written = subjectAt(shapes, scopes, contract, scope);
    const head = generics.heads.of(shapes.program.types.nominalOwner(written.type));
    if (head === null) {
        return [];
    }
    const inside = entered(shapes, scopes, written);
    let types: Type[] = [];
    return argumentNames(shapes, scopes, head, inside, types);
}
