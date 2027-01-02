import { nativeBlock, structOwner, wide, backedElement } from "./backing.js";
import { typed, payloadOf } from "./generic/spelling.js";
// The native type of every slot. This is the only file that spells a type. A parameter gives its name, a container and an
// application spell their parts first. So the closed type Row<string, uint> is Row<K, V> with the arguments put in.
import { type ClassLayout, Cleanup } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { rolePointer, roleSimdPacked } from "@source/facts";
import {
    type Kind,
    kindAbsence,
    kindArray,
    kindCallable,
    kindError,
    kindInterface,
    kindList,
    kindNever,
    kindSlice,
    kindString,
    kindUnion,
    kindVoid,
    produces,
    steps,
} from "@types/domains/domains";
import { type Carrier, carrierBlock, carrierUnsafeCell, carrierWord } from "@types/rows/carrier";
import type { TypeId } from "@types/rows/type-rows";
import { CallableForm, CallableInput, callableName } from "../tree/callable.js";
import { Type, bindingType } from "../tree/type.js";
import { argumentsOf } from "./application.js";
import { carrierType, Element } from "./carrier.js";
import {
    clrHandle,
    fieldRun,
    inlineCount,
    nativeHandle,
    opaqueValue,
    ownStruct,
    platformOwner,
    scalarName,
    storedHandle,
    storedSlot,
} from "./class.js";
import { type GenericForm } from "./generic/classes.js";
import { className, qualified } from "./platform.js";
import { unionLoan } from "./loan.js";
import { type Scopes, Written } from "./scopes.js";
import { fits, type Shapes } from "./size.js";
import { nullablePayload, tagged } from "./union.js";

const owner: string = "global::Tsonic.Runtime.Owner";

export function plainType(kind: Kind): Type | null {
    if (kind.same(kindInterface) || kind.same(kindCallable)) {
        let binding = bindingType();
        binding.retained = true;
        return binding;
    }
    if (kind.same(kindString)) {
        return new Type("string");
    }
    if (kind.same(kindAbsence)) {
        return new Type("byte");
    }
    if (kind.same(kindError)) {
        return errorType();
    }
    if (kind.same(kindVoid) || kind.same(kindNever)) {
        return new Type("void");
    }
    const name = scalarName(kind);
    if (name === null) {
        return null;
    }
    let type = new Type(name);
    type.scalar = true;
    return type;
}

export function errorType(): Type {
    let type = new Type("global::Tsonic.Runtime.ErrorValue");
    type.failure = true;
    return type;
}

export function managedType(): Type {
    return new Type("object");
}

// The name of a type as an argument or as the type of a slot. A shared object is a handle there.
export function slotName(type: Type): string {
    return type.indirect ? owner : type.keyword;
}

function known(type: TypeId): Written {
    return new Written(null, type, 0);
}

function part(program: Program, written: Written, position: uint32): Written {
    const declared = written.declared;
    const closed = program.types.argument(written.type, position);
    return declared === null || !program.types.open(declared)
        ? written.closed(closed)
        : new Written(program.types.argument(declared, position), closed, written.scope);
}

// The type of a slot of a closed type.
export function armType(shapes: Shapes, type: TypeId): Type {
    return slotType(shapes, null, known(type));
}

export function slotType(shapes: Shapes, scopes: Scopes | null, written: Written): Type {
    return placed(shapes, spelled(shapes, scopes, written), written);
}

function placed(shapes: Shapes, spelling: Type, written: Written): Type {
    let type = spelling;
    const declared = written.declared;
    if (declared !== null && shapes.program.types.open(declared)) {
        type.declared = declared.position;
    }
    type.closed = written.type.position;
    type.scope = written.scope;
    return type;
}

function spelled(shapes: Shapes, scopes: Scopes | null, written: Written): Type {
    const program: borrow<Program> = shapes.program;
    if (scopes !== null && written.open(program)) {
        const parameter = scopes.parameter(program, written);
        if (parameter !== null) {
            let type = new Type(parameter.name);
            type.variable = true;
            type.called = true;
            type.itemRelease = parameter.policy;
            // No body ends or copies the values of a parameter without a policy.
            type.retained = !parameter.policy.isEmpty();
            type.interior = shapes.table.interiors.lookup(parameter.declaration, parameter.position) !== null;
            return type;
        }
        const actual = scopes.actual(program, shapes.table.definitions, written);
        if (actual !== null) {
            let type = itemType(shapes, scopes, actual);
            type.argument = true;
            return type;
        }
        if (written.scope === 0 && scopes.fixed(program, written)) {
            return slotType(shapes, scopes, written.closed(written.type));
        }
    }
    const type = written.type;
    if (platformOwner(program, type)) {
        return foreignWritten(shapes, scopes, written);
    }
    const optional = optionalType(shapes, scopes, written, false);
    if (optional !== null) {
        return optional;
    }
    if (program.types.kind(type).same(kindCallable)) {
        return callableType(shapes, scopes, written);
    }
    const plain = plainBinding(shapes, type);
    if (plain !== null) {
        return plain;
    }
    const carrier = program.types.carrier(type);
    if (carrier !== null) {
        const open = written.declared === null ? null : program.types.carrier(written.declared);
        const element =
            open === null ? written.closed(carrier.element) : new Written(open.element, carrier.element, written.scope);
        return carrierWritten(shapes, scopes, carrier, element);
    }
    return (
        handleWritten(shapes, scopes, written) ??
        taskWritten(shapes, scopes, written) ??
        sequenceStorage(shapes, scopes, written, false) ??
        aggregateWritten(shapes, scopes, written)
    );
}

// A function value is an object of a class that derives from the class of its type: Function<uint, string>. The parts are
// written as the elements of a container are, so that a caller which knows only T names the same class.
function callableType(shapes: Shapes, scopes: Scopes | null, written: Written): Type {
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

export function callableForm(shapes: Shapes, scopes: Scopes | null, written: Written): CallableForm {
    const program: borrow<Program> = shapes.program;
    const type = written.type;
    const declared = written.declared;
    const origins = program.types.resultBinding(type);
    let inputs: CallableInput[] = [];
    let forms: string[] = [];
    for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
        const closed = program.types.parameterType(type, i);
        const open = declared === null ? null : program.types.parameterType(declared, i);
        let item = itemType(shapes, scopes, new Written(open, closed, written.scope));
        item.argument = true;
        const access = program.types.parameterAccess(type, i);
        item.writableView = item.view && access.mutable();
        const form =
            access.owned() || item.writableView
                ? "value"
                : origins.access.value() && origins.namesInput(false, i) && !item.view
                  ? "loan"
                  : access.mutable()
                    ? "ref"
                    : "in";
        inputs.push(new CallableInput(item, form));
        forms.push(form);
    }
    const closed = program.types.resultType(type);
    const kind = program.types.kind(closed);
    const open = declared === null ? null : program.types.resultType(declared);
    const output = new Written(open, closed, written.scope);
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
            } else if (tagged(program, closed)) {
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
export function plainBinding(shapes: Shapes, type: TypeId): Type | null {
    let value = plainType(shapes.program.types.storageKind(type));
    if (value !== null && value.binding) {
        value.retained = nativeBlock(shapes, type);
    }
    return value;
}

// A number, a string and a handle have a nullable form of C#. Every other `T | null` is Maybe<T>, and so is that of a
// parameter and of every type argument, so that List<Maybe<V>> is the same type inside and outside of its class.
function optionalType(shapes: Shapes, scopes: Scopes | null, written: Written, argument: boolean): Type | null {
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
    result.called = inside.called || shapes.selected.facts.needsExecutorRelease(payload.type);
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
    return handleWritten(shapes, null, known(type));
}

function handleWritten(shapes: Shapes, scopes: Scopes | null, written: Written): Type | null {
    const program: borrow<Program> = shapes.program;
    const id = written.type;
    if (clrHandle(program, id)) {
        return managedType();
    }
    const stored = storedHandle(program, id);
    if (stored || opaqueValue(program, id)) {
        const row: borrow<ClassLayout | null> = program.classLayout(id);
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
                (item.storage() && !item.variable && (!stored || !storedSlot(program, id, i))) ||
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
    const count = inlineCount(program, id);
    if (count === null && (!nativeHandle(program, id) || program.types.argumentCount(id) !== 1)) {
        return null;
    }
    const row: borrow<ClassLayout | null> = program.classLayout(id);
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
        is<Cleanup>(program.cleanup(arg))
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

function structName(shapes: Shapes, scopes: Scopes | null, written: Written): string {
    const program: borrow<Program> = shapes.program;
    const row: borrow<ClassLayout | null> = program.classLayout(written.type);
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
    return foreignWritten(shapes, null, known(type));
}

function foreignWritten(shapes: Shapes, scopes: Scopes | null, written: Written): Type {
    const inline = structOwner(shapes, written.type);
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
    return carrierWritten(shapes, null, row, known(row.element));
}

function carrierWritten(shapes: Shapes, scopes: Scopes | null, row: Carrier, written: Written): Type {
    const program: borrow<Program> = shapes.program;
    const id = row.element;
    const item = itemType(shapes, scopes, written);
    const layout = program.classLayout(id);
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
export function itemType(shapes: Shapes, scopes: Scopes | null, written: Written): Type {
    const program: borrow<Program> = shapes.program;
    const type = written.type;
    const kind = program.types.storageKind(type);
    if (kind.same(kindNever)) {
        return new Type("byte");
    }
    let item = slotType(shapes, scopes, written);
    if (item.nullable()) {
        const optional = optionalType(shapes, scopes, written, true);
        return optional === null ? item : placed(shapes, optional, written);
    }
    if (item.variable || item.optional || item.callable || shapes.table.generics.number(type) !== null) {
        return item;
    }
    // The list of the runtime copies and ends its own elements. A task and a sequence end themselves.
    if ((item.block && item.inlineStorage.isEmpty()) || produces(kind)) {
        item.itemRelease = `StoredItems<${slotName(item)}>`;
        return item;
    }
    // A zero-filled matrix duplicates independently allocated zero rows.
    if (kind.same(kindArray) && item.policy === null) {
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
function element(shapes: Shapes, scopes: Scopes | null, written: Written): Type | null {
    const program: borrow<Program> = shapes.program;
    const kind = program.types.storageKind(written.type);
    if (
        plainType(kind) === null &&
        !kind.same(kindUnion) &&
        !ownStruct(program, written.type) &&
        !kind.library() &&
        program.classLayout(written.type) === null
    ) {
        return null;
    }
    return itemType(shapes, scopes, written);
}

export function itemPolicy(shapes: Shapes, item: Type): string {
    if (item.variable && item.itemRelease.isEmpty()) {
        throw new Error("A parameter without a policy in a container");
    }
    if (!item.appliedPolicy.isEmpty()) {
        return item.appliedPolicy;
    }
    const closed = item.closed;
    if (!item.variable && closed !== null && shapes.table.generics.policies.extra(closed).len() !== 0) {
        return `CompilerServices.Items${shapes.table.endNames[closed]}`;
    }
    return storagePolicy(shapes, item);
}

// The policy that copies and ends the values of a type.
export function storagePolicy(shapes: Shapes, item: Type): string {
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
    const own = produces(shapes.program.types.kind(type));
    const called = item.called || (!own && shapes.selected.facts.needsExecutorRelease(type));
    return called && item.storage() ? elementEnd(shapes, item) : "";
}

export function taskType(shapes: Shapes, type: TypeId): Type | null {
    return taskWritten(shapes, null, known(type));
}

function taskWritten(shapes: Shapes, scopes: Scopes | null, written: Written): Type | null {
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

function workItem(shapes: Shapes, scopes: Scopes | null, inner: Written): Type {
    const kind = shapes.program.types.kind(inner.type);
    return kind.same(kindVoid) || kind.same(kindNever)
        ? new Type("global::Tsonic.Runtime.Unit")
        : itemType(shapes, scopes, inner);
}

// LLD 5a. Use exactly the task payload policy for the dedicated owner.
export function workType(shapes: Shapes, scopes: Scopes | null, inner: Written, form: WorkForm): Type {
    const item = workItem(shapes, scopes, inner);
    const args = `${slotName(item)}, ${itemPolicy(shapes, item)}`;
    let result = new Type(`${form.owner}<${args}>`);
    result.runner = form.runner.isEmpty() ? "" : `${form.runner}<${args}>`;
    return producing(shapes, result, item, inner.type);
}

function sequenceWork(shapes: Shapes, scopes: Scopes | null, inner: Written): Type {
    const item = workItem(shapes, scopes, inner);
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
    return sequenceStorage(shapes, null, known(type), false);
}

export function sequenceBlock(shapes: Shapes, type: TypeId): Type | null {
    return sequenceStorage(shapes, null, known(type), true);
}

// An imported array owns a backing block until the public call returns.
function sequenceStorage(shapes: Shapes, scopes: Scopes | null, written: Written, backing: boolean): Type | null {
    const program: borrow<Program> = shapes.program;
    const type = written.type;
    const kind = program.types.kind(type);
    if (!kind.same(kindArray) && !kind.same(kindList) && !kind.same(kindSlice)) {
        return null;
    }
    const inner = program.types.argument(type, 0);
    const item = itemType(shapes, scopes, part(program, written, 0));
    if (item.keyword === "void") {
        return null;
    }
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
        shapes.selected.facts.hasDuty(inner) ||
        shapes.table.platformEnd.at(inner.position) !== 0 ||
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
    return aggregateWritten(shapes, null, known(type));
}

function aggregateWritten(shapes: Shapes, scopes: Scopes | null, written: Written): Type {
    const index = shapes.table.indices.at(written.type.position);
    if (index === 0) {
        throw new Error("Expected a closed aggregate layout");
    }
    const row = shapes.table.aggregates[index - 1];
    const form: borrow<GenericForm | null> = shapes.table.generics.form(written.type);
    if (form === null) {
        return row;
    }
    let types: Type[] = [];
    const names = argumentTypes(shapes, scopes, written, types);
    const args = names.len() === 0 ? "" : "<" + names.join(", ") + ">";
    let result = row.named(form.stem + args);
    result.called = form.called;
    for (const item of types) {
        result.include(item);
    }
    result.product = shapes.table.generics.product(shapes.program, written.type);
    if (result.storage()) {
        result.itemRelease = `${result.indirect ? "OwnedItems" : "StoredItems"}<${form.stem}${args}>`;
    }
    const number = shapes.table.generics.number(written.type);
    const policy = number === null ? null : shapes.table.formNames.get(number);
    if (policy !== null) {
        result.appliedPolicy = `CompilerServices.Items${policy}${args}`;
    }
    return result;
}

// The struct that forwards to the cleanup of one application.
export function hookName(shapes: Shapes, type: TypeId): string {
    return "CompilerServices.Hook" + shapes.table.endNames[type.position];
}

// The type arguments of an application, then the policies, then the extra types. `types` gets those that stand in the
// source.
export function argumentTypes(shapes: Shapes, scopes: Scopes | null, written: Written, types: mut<Type[]>): string[] {
    const program: borrow<Program> = shapes.program;
    const definitions: borrow<Definitions> = shapes.table.definitions;
    const form: borrow<GenericForm | null> = shapes.table.generics.form(written.type);
    let names: string[] = [];
    let policies: string[] = [];
    let ends: string[] = [];
    const use = argumentsOf(program, definitions, written);
    for (let i: uint32 = 0; i < use.len(); i += 1) {
        if (!typed(program, use[i].actual.type) || (form !== null && form.names[i].name.isEmpty())) {
            continue;
        }
        const kind = program.types.kind(use[i].actual.type);
        const item = kind.same(kindVoid)
            ? new Type("global::Tsonic.Runtime.Unit")
            : itemType(shapes, scopes, use[i].actual);
        types.push(item);
        names.push(slotName(item));
        if (form !== null && !form.names[i].policy.isEmpty()) {
            policies.push(itemPolicy(shapes, item));
        }
    }
    for (const name of policies) {
        names.push(name);
    }
    if (form !== null) {
        for (const extra of form.extras) {
            const field = program.field(program.at(fieldRun(program, written.type), extra.field));
            const item = armType(shapes, field.type);
            types.push(item);
            names.push(slotName(item));
            if (!extra.policy.isEmpty()) {
                ends.push(itemPolicy(shapes, item));
            }
        }
        for (const name of ends) {
            names.push(name);
        }
        if (!form.hook.isEmpty()) {
            names.push(hookName(shapes, written.type));
        }
    }
    return move(names);
}
