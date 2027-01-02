import { kindInterface } from "@types/domains/domains";
import type { InstanceId } from "@core/storage/key";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Call, type ExpressionKind } from "@core/bodies/expressions";
import { ReturnValue, Store, type StatementKind } from "@core/bodies/statements";
import {
    Deref,
    FieldPath,
    type Suspension,
    type ItemDelivery,
    type Location,
    type Use,
} from "@program/targets/control/events";
import { instanceTarget } from "@program/targets/parameters/dependence";
import type { Binding } from "../../tree/binding.js";
import { fieldAt, fieldRun, ownStruct, genericClass, openField } from "../../layout/class.js";
import type { ResultBinding } from "@types/rows/origins";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { BindingRef, type StatementRef } from "@core/bodies/structure";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import {
    type SelectedBody,
    type Signature,
    type Invocation,
    Host,
    Ordinary,
    ConstructorBody,
} from "@program/targets/control/bodies";
import { type TypeId, Variable } from "@types/rows/type-rows";
import { variablePosition } from "../types/parameters.js";
import { TakenNames } from "../../selection/taken.js";
import { Intrinsic, intrinsicAny, intrinsicChange, intrinsicPointer, intrinsicRead } from "../../tree/intrinsic.js";
import type { Run } from "../../tree/run.js";
import { OriginOfPlaces, Associated, changeOrigin, type OriginName, originChange, Type } from "../../tree/type.js";
import type { Link } from "./link.js";

// Applied parameters own the origins inside them. The containing record owns
// the loan of the parameter, even if it also stores that loan as a type argument.
export function argumentLoans(link: mut<Link>, value: Id<Type>): Id<Type> {
    const name = link.tree.types.at(value).name;
    const from = link.tree.types.at(value).inputs;
    if (from.count === 0) {
        if (is<Intrinsic>(name) && (name.name === intrinsicChange.name || name.name === intrinsicRead.name)) {
            return link.argumentOrigin(name.name === intrinsicChange.name);
        }
        return value;
    }
    let inputs = new IdList<Type>();
    let changed = false;
    for (let i: uint32 = 0; i < from.count; i += 1) {
        const old = link.tree.types.item(from, i);
        const next = argumentLoans(link, old);
        inputs.append(next);
        changed = changed || !old.same(next);
    }
    if (!changed) {
        return value;
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(name, run));
}

export function bindArguments(link: mut<Link>, owner: TypeId, value: Id<Type>): void {
    const from = link.tree.types.at(value).inputs;
    const count = link.names.families.generics.count(link.program, owner);
    let args = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const old = link.tree.types.item(from, i);
        args.append(argumentLoans(link, old));
    }
    link.constructorArguments = count === 0 ? null : link.tree.types.run(args);
}

function argumentIndex(link: Link, owner: TypeId, declared: TypeId | null): uint32 | null {
    if (declared === null) {
        return null;
    }
    const position = variablePosition(link, declared, owner);
    if (position === null || position >= link.program.types.argumentCount(owner)) {
        return null;
    }
    return link.names.families.variable(owner, null, position);
}

export function boundArgument(link: Link, owner: TypeId, declared: TypeId | null): Id<Type> | null {
    const args = link.constructorArguments;
    if (args === null) {
        return null;
    }
    const index = argumentIndex(link, owner, declared);
    return index === null ? null : link.tree.types.item(args, index);
}

export function finishArguments(link: mut<Link>, owner: TypeId, value: Id<Type>): Id<Type> {
    const args = link.constructorArguments;
    if (args === null) {
        return value;
    }
    const from = link.tree.types.at(value).inputs;
    const name = link.tree.types.at(value).name;
    const extra = link.names.families.generics.extraCount(link.program, owner);
    let inputs = new IdList<Type>();
    for (let i: uint32 = 0; i < args.count; i += 1) {
        inputs.append(link.tree.types.item(args, i));
    }
    for (let i: uint32 = 0; i < extra; i += 1) {
        const field = link.names.families.generics.extraField(link.program, owner, i);
        const stored = link.tree.types.item(from, args.count + i);
        const declared = openField(link.program, link.names.families.source, owner, field);
        inputs.append(
            fieldAt(link.program, owner, field).content.mutable() || boundArgument(link, owner, declared) === null
                ? stored
                : fieldOrigins(link, owner, field, stored),
        );
    }
    for (let i: uint32 = args.count + extra; i < from.count; i += 1) {
        inputs.append(link.tree.types.item(from, i));
    }
    link.constructorArguments = null;
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(name, run));
}

// Opaque protocols have a single origin. A user record instead names each loan.
export function protocolChanges(link: mut<Link>, present: boolean): Run<Type> | null {
    if (!present) {
        return null;
    }
    let row = new IdList<Type>();
    row.append(link.plain(originChange));
    return link.tree.types.run(row);
}

function named(link: Link, type: TypeId, index: uint32, used: mut<TakenNames>): OriginName {
    const source = link.names.families.changes.name(type, index);
    const preferred = link.names.spelling.value(source);
    return changeOrigin(used.free(0, preferred));
}

export function headerChanges(link: mut<Link>, type: TypeId): Run<Type> | null {
    const width = link.names.families.changes.count(type);
    if (width === 0) {
        return null;
    }
    let names = new TakenNames();
    let row = new IdList<Type>();
    for (let i: uint32 = 0; i < width; i += 1) {
        const origin = named(link, type, i, names);
        row.append(link.plain(origin));
    }
    return link.tree.types.run(row);
}

// Each field starts a separate projection. Its own pointer comes before the loans in its target.
// A nested struct lists its origins at the end, after the type arguments, in the native spelling.
class Projection {
    readonly owner: TypeId;
    readonly field: uint32 | null;
    position: uint32;
    whole: boolean;
    input: uint32 | null;
    result: boolean;
    writable: boolean;
    record: Id<Type> | null;
    alternative: Id<Type> | null;
    private names: Run<Type> | null;

    constructor(owner: TypeId, field: uint32 | null, skip: boolean) {
        this.owner = owner;
        this.field = field;
        this.position = skip ? 1 : 0;
        this.whole = false;
        this.input = null;
        this.result = false;
        this.writable = false;
        this.record = null;
        this.alternative = null;
        this.names = null;
    }

    next(this: mut<Projection>, link: mut<Link>): Id<Type> {
        const field = this.field;
        if (field === null && !this.whole) {
            return link.plain(intrinsicAny);
        }
        const index =
            field === null ? this.position : link.names.families.changes.inField(this.owner, field, this.position);
        this.position += 1;
        const input = this.input;
        if (
            input !== null &&
            field !== null &&
            (this.writable || link.names.families.changes.overlaps(this.owner, field, index))
        ) {
            return link.changeInput(input, index);
        }
        if (this.names === null) {
            this.names = headerChanges(link, this.owner);
        }
        const names = this.names;
        if (names === null || index >= names.count) {
            throw new Error("Missing declaration of a projected change origin");
        }
        const declared = link.tree.types.item(names, index);
        if (this.result) {
            return link.joinedChange(index, declared);
        }
        const record = this.record;
        if (record === null) {
            return declared;
        }
        const origin = link.tree.types.at(declared).name;
        if (!is<OriginName>(origin)) {
            throw new Error("Missing native name of a projected change origin");
        }
        const first = link.plain(new Associated(record, origin.name));
        const other = this.alternative;
        if (other === null) {
            return first;
        }
        let places = new IdList<Type>();
        places.append(first);
        places.append(link.plain(new Associated(other, origin.name)));
        const run = link.tree.types.run(places);
        return link.plain(new OriginOfPlaces(run, false));
    }

    private marker(link: Link, type: Id<Type>): boolean {
        const name = link.tree.types.at(type).name;
        return (
            (is<OriginName>(name) && name.name === originChange.name) ||
            (is<Intrinsic>(name) && name.name === intrinsicChange.name)
        );
    }

    apply(this: mut<Projection>, link: mut<Link>, type: Id<Type>): Id<Type> {
        if (this.marker(link, type)) {
            return this.next(link);
        }
        const from = link.tree.types.at(type).inputs;
        if (from.count === 0) {
            return type;
        }
        const name = link.tree.types.at(type).name;
        let inputs = new IdList<Type>();
        for (let i: uint32 = 0; i < from.count; i += 1) {
            const before = link.tree.types.item(from, i);
            if (this.marker(link, before)) {
                inputs.append(this.next(link));
            } else {
                inputs.append(before);
            }
        }
        let changed = false;
        for (let i: uint32 = 0; i < from.count; i += 1) {
            const before = link.tree.types.item(from, i);
            if (inputs.at(i).same(before)) {
                const after = this.apply(link, before);
                inputs.replace(i, after);
            }
            changed = changed || !inputs.at(i).same(before);
        }
        if (!changed) {
            return type;
        }
        const run = link.tree.types.run(inputs);
        return link.tree.types.add(new Type(name, run));
    }
}

// A storage pointer repeats a field's origin, including when the pointee has no loans.
export function storageOrigins(link: mut<Link>, type: TypeId, value: Id<Type>): Id<Type> {
    const width = link.names.families.changes.count(type);
    if (width === 0 || !genericClass(link.program, type)) {
        return value;
    }
    const extras = link.names.families.generics.extraCount(link.program, type);
    if (extras === 0) {
        return value;
    }
    const count = link.names.families.generics.count(link.program, type);
    const from = link.tree.types.at(value).inputs;
    const name = link.tree.types.at(value).name;
    let inputs = new IdList<Type>();
    for (let i: uint32 = 0; i < from.count; i += 1) {
        inputs.append(link.tree.types.item(from, i));
    }
    let changed = false;
    for (let i: uint32 = 0; i < extras; i += 1) {
        const field = link.names.families.generics.extraField(link.program, type, i);
        if (!fieldAt(link.program, type, field).content.mutable()) {
            continue;
        }
        const declared = openField(link.program, link.names.families.source, type, field);
        const index = argumentIndex(link, type, declared);
        const storage = link.tree.types.at(inputs.at(count + i)).name;
        if (index === null || !is<Intrinsic>(storage) || storage.name !== intrinsicPointer.name) {
            continue;
        }
        const slot = link.names.families.changes.inField(type, field, 0);
        const origin = inputs.at(from.count - width + slot);
        const pointer = link.typeOf2(intrinsicPointer, inputs.at(index), origin);
        inputs.replace(count + i, pointer);
        changed = true;
    }
    if (!changed) {
        return value;
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(name, run));
}

export function hasChangeSlots(link: Link, type: TypeId): boolean {
    return (
        link.names.families.changes.count(type) !== 0 || (genericClass(link.program, type) && link.layout.changes(type))
    );
}

// Only descend into the written arguments. The header already accounts for recursive fields.
function projectArguments(link: mut<Link>, type: TypeId, args: mut<IdList<Type>>, source: Id<Type> | null): void {
    const formals = link.names.families.source.formals(type);
    for (let i: uint32 = 0; i < link.program.types.argumentCount(type); i += 1) {
        const index = link.names.families.variable(type, null, i);
        if (index === null) {
            continue;
        }
        const actual = link.program.types.argument(type, i);
        const value = args.at(index);
        if (
            link.tree.types.at(value).inputs.count === 0 ||
            !ownStruct(link.program, actual) ||
            !hasChangeSlots(link, actual)
        ) {
            continue;
        }
        let member: Id<Type> | null = null;
        if (source !== null) {
            const name = i < rowCount(formals) ? rowAt(formals, i).name : null;
            const word = link.parameterName(index, name);
            member = link.plain(new Associated(source, word));
        }
        const projected = recordOrigins(link, actual, value, member, false);
        args.replace(index, projected);
    }
}

// A record's own change positions are the trailing arguments. Preserve all type arguments.
function recordOrigins(
    link: mut<Link>,
    type: TypeId,
    value: Id<Type>,
    source: Id<Type> | null,
    result: boolean,
): Id<Type> {
    const changes = headerChanges(link, type);
    const nested = !result && genericClass(link.program, type) && link.names.families.applied(type);
    if (changes === null && !nested) {
        return value;
    }
    const width: uint32 = changes === null ? 0 : changes.count;
    const name = link.tree.types.at(value).name;
    const from = link.tree.types.at(value).inputs;
    if (from.count < width) {
        throw new Error("A record needs all of its change positions");
    }
    let args = new IdList<Type>();
    for (let i: uint32 = 0; i < from.count - width; i += 1) {
        args.append(link.tree.types.item(from, i));
    }
    if (nested) {
        projectArguments(link, type, args, source);
    }
    for (let i: uint32 = 0; changes !== null && i < changes.count; i += 1) {
        if (result) {
            const declared = link.tree.types.item(changes, i);
            args.append(link.joinedChange(i, declared));
        } else if (source === null) {
            args.append(link.writableOrigin());
        } else {
            const slot = link.tree.types.at(link.tree.types.item(changes, i)).name;
            if (!is<OriginName>(slot)) {
                throw new Error("A record read needs a named origin");
            }
            const member = slot.name;
            let places = new IdList<Type>();
            places.append(link.plain(new Associated(source, member)));
            const run = link.tree.types.run(places);
            args.append(link.plain(new OriginOfPlaces(run, true)));
        }
    }
    const run = link.tree.types.run(args);
    const applied = link.tree.types.add(new Type(name, run));
    return storageOrigins(link, type, applied);
}

export function argumentOrigins(link: mut<Link>, type: TypeId, value: Id<Type>, source: Id<Type> | null): Id<Type> {
    return recordOrigins(link, type, value, source, false);
}

export function joinedOrigins(
    link: mut<Link>,
    type: TypeId,
    value: Id<Type>,
    first: Id<Type>,
    second: Id<Type>,
): Id<Type> {
    let offset = new Projection(type, null, false);
    offset.whole = true;
    offset.record = first;
    offset.alternative = second;
    return offset.apply(link, value);
}

export function objectOrigins(link: mut<Link>, type: TypeId, value: Id<Type>, record: Id<Type> | null): Id<Type> {
    let offset = new Projection(type, null, false);
    offset.whole = true;
    offset.record = record;
    return offset.apply(link, value);
}

export function resultOrigins(link: mut<Link>, type: TypeId, value: Id<Type>): Id<Type> {
    return recordOrigins(link, type, value, null, true);
}

export function fieldOrigins(link: mut<Link>, owner: TypeId, field: uint32, type: Id<Type>): Id<Type> {
    let offset = new Projection(owner, field, false);
    offset.result = link.joinsChanges();
    if (link.constructorArguments !== null) {
        const declared = openField(link.program, link.names.families.source, owner, field);
        const argument = boundArgument(link, owner, declared);
        if (argument !== null) {
            const content = fieldAt(link.program, owner, field).content;
            if (content.owned()) {
                return argument;
            }
            const name = link.tree.types.at(type).name;
            if (is<Intrinsic>(name) && name.name === intrinsicPointer.name) {
                const inputs = link.tree.types.at(type).inputs;
                const before = link.tree.types.item(inputs, 1);
                const origin = content.mutable() ? offset.next(link) : before;
                return link.typeOf2(intrinsicPointer, argument, origin);
            }
        }
    }
    return link.names.families.changes.count(owner) === 0 ? type : offset.apply(link, type);
}

// The first field starts the projection. Embedded constructors can take different paths below that field.
function below(link: Link, rows: ResultBinding, index: uint32, depth: uint32, owner: TypeId): uint32 {
    const step = rows.field(index, depth);
    const field = link.names.families.changes.field(owner, step.position);
    if (field === null) {
        throw new Error("Unknown field on the path of a retained loan");
    }
    const nested = fieldAt(link.program, owner, field);
    let offset: uint32 = 0;
    if (depth + 1 < rows.at(index).fieldCount()) {
        offset = below(link, rows, index, depth + 1, nested.type);
        if (nested.content.mutable()) {
            offset += 1;
        }
    }
    return link.names.families.changes.inField(owner, field, offset);
}

// A backing summary may stop at the input even though the selected place names its field.
function fieldOf(place: Location | null, source: BindingRef): uint32 | null {
    if (place === null || !is<BindingRef>(place.root) || place.root.position !== source.position) {
        return null;
    }
    let field: uint32 | null = null;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const part = rowAt(place.path, i);
        if (is<FieldPath>(part) && field === null) {
            field = part.index;
        } else if (!is<Deref>(part)) {
            return null;
        }
    }
    return field;
}

// Shared rejects an argument containing a loan when the owned interface contributes no
// origin to the constructed value. This says nothing about an ordinary incoming loan.
function independentOwner(link: Link, body: SelectedBody): boolean {
    const signature: borrow<Signature> = body.signature;
    if (!is<ConstructorBody>(body.form) || link.program.types.binding(signature.result.origins).count() !== 0) {
        return false;
    }
    const type = signature.result.type;
    return link.layout.reads(type) && !link.layout.contents.containsLoan(type) && !link.layout.changes(type);
}

function independentInput(link: Link, body: SelectedBody): boolean {
    const signature: borrow<Signature> = body.signature;
    let found = false;
    for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
        const input = body.binding(rowAt(signature.parameters, i));
        if (input.mode.owned() && link.program.types.kind(input.type).same(kindInterface)) {
            found = true;
        } else if (link.layout.reads(input.type) || link.layout.changes(input.type)) {
            return false;
        }
    }
    return found;
}

// A wrapper can receive its sole descriptor through a field initializer. Each store
// to that field must be a constructor with the same empty input proof.
export function independentConstruction(link: Link, id: InstanceId): boolean {
    if (link.inDevice()) {
        return false;
    }
    const body = link.layout.selected.body(id.position, new Host());
    const form = body.form;
    const type = body.signature.result.type;
    if (!is<ConstructorBody>(form) || !independentOwner(link, body)) {
        return false;
    }
    if (independentInput(link, body)) {
        return true;
    }
    const fields = fieldRun(link.program, type);
    let field: uint32 | null = null;
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const row = fieldAt(link.program, type, i);
        if (link.layout.reads(row.type)) {
            if (field !== null || !row.content.owned()) {
                return false;
            }
            field = i;
        }
    }
    if (field === null) {
        return false;
    }
    const retained: borrow<List<StatementRef>> = link.names.records.order(body).retained;
    let stored = false;
    for (let i: uint32 = 0; i < rowCount(retained); i += 1) {
        const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(rowAt(retained, i)).kind;
        if (!is<Store<Use>>(node)) {
            continue;
        }
        const destination = fieldOf(body.place(node.place), form.receiver);
        if (destination === null || destination !== field) {
            continue;
        }
        const target = instanceTarget(body.expression(node.value.expression).kind);
        if (target === null) {
            return false;
        }
        const callee = link.layout.selected.body(target.position, new Host());
        if (!independentOwner(link, callee) || !independentInput(link, callee)) {
            return false;
        }
        stored = true;
    }
    return stored;
}

export function independentValue(link: Link, body: SelectedBody, use: Use): boolean {
    if (link.inDevice()) {
        return false;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(use.expression).kind;
    if (!is<Call<Use, Invocation>>(kind) || !is<Host>(kind.target.domain)) {
        return false;
    }
    const id = instanceTarget(kind);
    if (id === null) {
        return false;
    }
    const callee = link.layout.selected.body(id.position, new Host());
    if (is<ConstructorBody>(callee.form)) {
        return independentConstruction(link, id);
    }
    const result = callee.signature.result;
    return (
        is<Ordinary>(callee.form) &&
        result.mode.owned() &&
        link.program.types.binding(result.origins).count() === 0 &&
        independentReturn(link, callee)
    );
}

export function independentReturn(link: Link, body: SelectedBody): boolean {
    const handoffs: borrow<List<StatementRef>> = link.names.records.order(body).handoffs;
    let returned = false;
    for (let i: uint32 = 0; i < rowCount(handoffs); i += 1) {
        const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(rowAt(handoffs, i)).kind;
        if (!is<ReturnValue<Use>>(node)) {
            continue;
        }
        const value: borrow<Use | null> = node.value;
        const target = value === null ? null : instanceTarget(body.expression(value.expression).kind);
        if (target === null || !independentConstruction(link, target)) {
            return false;
        }
        returned = true;
    }
    return returned;
}

function returnedIndex(link: Link, body: SelectedBody, source: BindingRef): uint32 | null {
    const type = body.binding(source).type;
    if (link.names.families.changes.count(type) === 0) {
        return null;
    }
    const retained: borrow<List<StatementRef>> = link.names.records.order(body).retained;
    let index: uint32 | null = null;
    for (let i: uint32 = 0; i < rowCount(retained); i += 1) {
        const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(rowAt(retained, i)).kind;
        if (!is<ReturnValue<Use>>(node)) {
            continue;
        }
        const value: borrow<Use | null> = node.value;
        const field = value === null ? null : fieldOf(body.place(value), source);
        if (field === null || (index !== null && index !== field)) {
            return null;
        }
        index = field;
    }
    if (index === null || !fieldAt(link.program, type, index).content.mutable()) {
        return null;
    }
    return link.names.families.changes.inField(type, index, 0);
}

export function returnedField(
    link: mut<Link>,
    body: SelectedBody,
    source: BindingRef,
    name: Id<Binding>,
): Id<Type> | null {
    const index = returnedIndex(link, body, source);
    if (index === null) {
        return null;
    }
    const names = headerChanges(link, body.binding(source).type);
    if (names === null) {
        return null;
    }
    const origin = link.tree.types.at(link.tree.types.item(names, index)).name;
    if (!is<OriginName>(origin)) {
        throw new Error("Missing field origin on a returned loan");
    }
    const member = origin.name;
    const owner = link.plain(name);
    let places = new IdList<Type>();
    places.append(link.plain(new Associated(owner, member)));
    const run = link.tree.types.run(places);
    return link.plain(new OriginOfPlaces(run, true));
}

function supplied(body: SelectedBody, rows: ResultBinding, i: uint32, input: BindingRef): boolean {
    const position = rows.at(i).parameter;
    return (
        position !== null &&
        rows.at(i).fieldCount() !== 0 &&
        rowAt(body.signature.parameters, position).position === input.position
    );
}

function pathInside(rows: ResultBinding, i: uint32, inner: ResultBinding, j: uint32): boolean {
    if (rows.at(i).fieldCount() !== inner.at(j).fieldCount() + 1) {
        return false;
    }
    for (let k: uint32 = 0; k < inner.at(j).fieldCount(); k += 1) {
        if (rows.field(i, k + 1).position !== inner.field(j, k).position) {
            return false;
        }
    }
    return true;
}

// Resolve through the called constructor only when the actual place is this input itself.
function retainedByCall(
    link: Link,
    body: SelectedBody,
    input: BindingRef,
    value: Use,
    active: mut<Uint32Vector>,
): uint32 | null {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(value.expression).kind;
    const target = instanceTarget(kind);
    if (target === null || !is<Call<Use, Invocation>>(kind)) {
        return null;
    }
    const callee = link.layout.selected.body(target.position, new Host());
    if (!is<ConstructorBody>(callee.form)) {
        return null;
    }
    const rows = link.program.types.binding(body.signature.result.origins);
    const inner = link.program.types.binding(callee.signature.result.origins);
    let result: uint32 | null = null;
    for (let i: uint32 = 0; i < rowCount(kind.inputs); i += 1) {
        const place: borrow<Location | null> = body.place(rowAt(kind.inputs, i));
        if (place === null || !is<BindingRef>(place.root) || place.root.position !== input.position) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(place.path); j += 1) {
            if (!is<Deref>(rowAt(place.path, j))) {
                return null;
            }
        }
        if (i >= rowCount(callee.signature.parameters)) {
            return null;
        }
        const found = retainedRow(link, callee, rowAt(callee.signature.parameters, i), active);
        if (found === null) {
            return null;
        }
        let matched = false;
        for (let j: uint32 = 0; j < rows.count(); j += 1) {
            if (supplied(body, rows, j, input) && pathInside(rows, j, inner, found)) {
                if (result !== null && result !== j) {
                    return null;
                }
                result = j;
                matched = true;
            }
        }
        if (!matched) {
            return null;
        }
    }
    return result;
}

function byStores(
    link: Link,
    body: SelectedBody,
    input: BindingRef,
    field: uint32,
    active: mut<Uint32Vector>,
): uint32 | null {
    const form = body.form;
    if (!is<ConstructorBody>(form)) {
        return null;
    }
    const retained: borrow<List<StatementRef>> = link.names.records.order(body).retained;
    let answer: uint32 | null = null;
    for (let i: uint32 = 0; i < rowCount(retained); i += 1) {
        const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(rowAt(retained, i)).kind;
        if (!is<Store<Use>>(node)) {
            continue;
        }
        const destinationField = fieldOf(body.place(node.place), form.receiver);
        if (destinationField === null || destinationField !== field) {
            continue;
        }
        const next = retainedByCall(link, body, input, node.value, active);
        if (next === null || (answer !== null && answer !== next)) {
            return null;
        }
        answer = next;
    }
    return answer;
}

function retainedRow(link: Link, body: SelectedBody, input: BindingRef, active: mut<Uint32Vector>): uint32 | null {
    const rows = link.program.types.binding(body.signature.result.origins);
    let first: uint32 | null = null;
    let several = false;
    for (let i: uint32 = 0; i < rows.count(); i += 1) {
        if (!supplied(body, rows, i, input)) {
            continue;
        }
        if (first === null) {
            first = i;
        } else if (rows.field(first, 0).position !== rows.field(i, 0).position) {
            return null;
        } else {
            several = true;
        }
    }
    if (first === null || !several) {
        return first;
    }
    for (let i: uint32 = 0; i < active.count(); i += 1) {
        if (active.at(i) === body.number) {
            return null;
        }
    }
    const field = link.names.families.changes.field(body.signature.result.type, rows.field(first, 0).position);
    if (field === null) {
        return null;
    }
    active.append(body.number);
    const answer = byStores(link, body, input, field, active);
    active.pop();
    return answer;
}

// A whole record contributes every carried position, in the order of the record itself.
function transferredField(link: Link, body: SelectedBody, input: BindingRef): uint32 | null {
    const form = body.form;
    if (!is<ConstructorBody>(form) || !body.binding(input).mode.owned()) {
        return null;
    }
    const owner = body.signature.result.type;
    const rows = link.program.types.binding(body.signature.result.origins);
    let field: uint32 | null = null;
    for (let i: uint32 = 0; i < rows.count(); i += 1) {
        if (!supplied(body, rows, i, input)) {
            continue;
        }
        const next = link.names.families.changes.field(owner, rows.field(i, 0).position);
        if (next === null || (field !== null && field !== next)) {
            return null;
        }
        field = next;
    }
    if (field === null || !fieldAt(link.program, owner, field).type.same(body.binding(input).type)) {
        return null;
    }
    const retained: borrow<List<StatementRef>> = link.names.records.order(body).retained;
    let seen = false;
    for (let i: uint32 = 0; i < rowCount(retained); i += 1) {
        const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(rowAt(retained, i)).kind;
        if (!is<Store<Use>>(node)) {
            continue;
        }
        const target = fieldOf(body.place(node.place), form.receiver);
        if (target === null || target !== field) {
            continue;
        }
        const place: borrow<Location | null> = body.place(node.value);
        if (
            place === null ||
            !is<BindingRef>(place.root) ||
            place.root.position !== input.position ||
            rowCount(place.path) !== 0
        ) {
            return null;
        }
        seen = true;
    }
    return seen ? field : null;
}

function destination(link: Link, body: SelectedBody, input: BindingRef, skip: boolean): Projection {
    const owner = body.signature.result.type;
    const rows = link.program.types.binding(body.signature.result.origins);
    const transferred = transferredField(link, body, input);
    if (transferred !== null) {
        let direct = new Projection(owner, transferred, skip);
        direct.input = input.position;
        return move(direct);
    }
    let active = new Uint32Vector(0xffff_ffff);
    const i = retainedRow(link, body, input, active);
    if (i !== null) {
        const field = link.names.families.changes.field(owner, rows.field(i, 0).position);
        if (field !== null) {
            let offset = new Projection(owner, field, skip);
            offset.input = input.position;
            if (rows.at(i).fieldCount() > 1 && link.names.families.changes.count(owner) !== 0) {
                const nested = fieldAt(link.program, owner, field);
                offset.position += below(link, rows, i, 1, nested.type);
                if (nested.content.mutable()) {
                    offset.position += 1;
                }
            }
            return move(offset);
        }
    }
    return new Projection(owner, null, false);
}

// A single source may reach several positions. Keep its origin in every possible destination.
function allDestinations(link: mut<Link>, body: SelectedBody, input: BindingRef): Id<Type> | null {
    const owner = body.signature.result.type;
    if (link.names.families.changes.count(owner) === 0 || !body.binding(input).mode.mutable()) {
        return null;
    }
    const origins = body.signature.result.origins;
    const count = link.program.types.binding(origins).count();
    let value: Id<Type> | null = null;
    for (let i: uint32 = 0; i < count; i += 1) {
        if (!supplied(body, link.program.types.binding(origins), i, input)) {
            continue;
        }
        const position = below(link, link.program.types.binding(origins), i, 0, owner);
        if (value === null) {
            value = link.changeInput(input.position, position);
        } else {
            link.retainChange(input.position, position, value);
        }
    }
    return value;
}

export function storedOrigin(link: mut<Link>, body: SelectedBody, input: BindingRef): Id<Type> | null {
    let offset = destination(link, body, input, false);
    if (offset.field === null) {
        return allDestinations(link, body, input);
    }
    offset.writable = link.names.records.order(body).writesThrough.at(input.position) !== 0;
    return offset.next(link);
}

export function inputOrigins(link: mut<Link>, body: SelectedBody, input: BindingRef, type: Id<Type>): Id<Type> {
    let offset = destination(link, body, input, body.binding(input).mode.mutable());
    const field = offset.field;
    if (field !== null) {
        const declared = openField(link.program, link.names.families.source, offset.owner, field);
        if (declared !== null && is<Variable>(link.program.types.at(declared).shape)) {
            return boundArgument(link, offset.owner, declared) ?? type;
        }
    }
    offset.writable = link.names.records.order(body).writesThrough.at(input.position) !== 0;
    return offset.apply(link, type);
}
