import type { ModuleKey } from "@source/project";
import { IdList } from "@base/identity/list";
import { type Carrier, carrierWord } from "@types/rows/carrier";
import { optionalPayload } from "@program/types/type-contents";
import { Id } from "@base/identity/id";
import { type Layout, fieldLifetimes } from "../../layout/layout.js";
import type { Lending, LentNames } from "../../layout/origins.js";
import { type ImplicitlyCopyable, type borrow, is, type mut, type uint32, Error, move } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Program } from "@program/rows/program";
import { scalarAt, sliceUnits, startsAt, unitLength } from "@platform/strings";
import { unitWidth } from "@platform/text";
import { arrowPath, identifier } from "../../selection/names.js";
import { concat, decimal } from "../../platform/format.js";
import { readPath } from "../../layout/view.js";
import {
    kindArray,
    kindTypeConstructor,
    kindAsyncSequence,
    kindCallable,
    kindInterface,
    kindList,
    kindSequence,
    kindSlice,
    kindStaticValue,
    kindString,
    kindTask,
    kindUInt32,
    kindUnion,
    kindNominal,
    kindRecord,
} from "@types/domains/domains";
import {
    type PassingMode,
    type TypeId,
    readPassing,
    BoundEntry,
    Application,
    Variable,
    InterfaceType,
    ConstructorType,
    type TypeRow,
} from "@types/rows/type-rows";
import { nativeOwner, pointerClass } from "../../layout/class.js";
import { nullable, tagged, readRecord, absence } from "../../layout/union.js";
import { representation } from "../../layout/carrier.js";
import { scalarType } from "../../layout/shape.js";
import { Type } from "../../tree/type.js";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { executorReference, valueExecutor } from "../../layout/driver.js";
import { resultPassing } from "../../layout/loan.js";
import { routineSubject } from "@program/targets/parameters/subject";
import type { Bounds } from "../../layout/bounds.js";
import type { Families } from "../../layout/definitions.js";
import { rowAt, rowCount } from "@platform/list";
import type { Definitions } from "@program/targets/definitions";
import type { Run } from "../../tree/run.js";
import type { Joins } from "../../layout/joins.js";

export class ReleaseScope implements ImplicitlyCopyable {
    readonly owner: TypeId;
    constructor(owner: TypeId) {
        this.owner = owner;
    }
}

export class Forms {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;

    constructor(program: Program, layout: Layout) {
        this.program = program;
        this.layout = layout;
    }
}

function resource(forms: Forms, id: TypeId): string | null {
    const kind = forms.program.types.kind(id);
    if (kind.same(kindTask)) {
        return "tsonic_runtime::task::Task";
    }
    if (kind.same(kindSequence)) {
        return "tsonic_runtime::sequence::Sequence";
    }
    if (kind.same(kindAsyncSequence)) {
        return "tsonic_runtime::sequence::AsyncSequence";
    }
    return null;
}

export function armType(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    const value = valueType(tree, forms, id);
    if (value === null || !forms.layout.boxes.has(id)) {
        return value;
    }
    return new Type("tsonic_runtime::Block", tree.types.add(value), null, null);
}

// One representation at a Rust generic boundary, whether the owner
// of the application is a class alias or a function.
export function nativeArgument(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    if (forms.program.types.kind(id).same(kindStaticValue)) {
        const value = forms.program.types.staticValue(id);
        if (is<string>(value)) {
            return null;
        }
        if (value.kind.same(kindUInt32)) {
            return new Type(decimal(value.bits.word3), null, null, null);
        }
        let type = scalarType(value.kind);
        if (type !== null) {
            type.constant = value.bits;
        }
        return type;
    }
    if (nativeOwner(forms.program, id)) {
        return new Type(forms.layout.structs.path(id), null, null, null);
    }
    return valueType(tree, forms, id);
}

// Row ids belong to this module. Only the value representation is
// independent of the input position and the passing mode.
// The box may own a value containing a loan. Keep the trait path as a
// type atom so public aliases and lifetimes compose through containers.
export function objectType(tree: mut<Tree>, forms: Forms, id: TypeId, ownedObject: boolean): Type {
    const path = tree.types.add(new Type(forms.layout.structs.path(id), null, null, null));
    let object = new Type(ownedObject ? "boxed-object" : "read-object", path, null, null);
    object.lifetimes = forms.layout.lifetime(id) ? 1 : 0;
    return object;
}

export function valueRow(tree: mut<Tree>, forms: Forms, id: TypeId): Id<Type> | null {
    const known = tree.typeIndex.lookup(id.position, 0);
    if (known !== null) {
        return new Id<Type>(known);
    }
    const type = buildValue(tree, forms, id);
    if (type === null) {
        return null;
    }
    const row = tree.types.add(type);
    tree.typeIndex.insert(id.position, 0, row.position);
    return row;
}

export function wholeType(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    const item = valueRow(tree, forms, id);
    return item === null ? null : new Type("&", item, null, null);
}

export function valueType(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    const row = valueRow(tree, forms, id);
    if (row === null) {
        return null;
    }
    return tree.types.at(row);
}

function machineType(tree: mut<Tree>, forms: Forms, row: Carrier): Type | null {
    const program: borrow<Program> = forms.program;
    const address = carrierWord.same(row.kind) && pointerClass(program, row.element);
    const element = address
        ? nativeArgument(tree, forms, program.types.argument(row.element, 0))
        : valueType(tree, forms, row.element);
    if (element === null) {
        return null;
    }
    return representation(tree, row, program.types.kind(row.element), element, address);
}

export function readArgument(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    if (!forms.layout.pointer(id, readPassing)) {
        return valueType(tree, forms, id);
    }
    const loan = contentType(tree, forms, id, readPassing, false);
    const referent = loan === null ? null : loan.inner;
    return referent === null ? null : tree.types.at(referent);
}

function appliedType(tree: mut<Tree>, forms: Forms, id: TypeId, spelling: Type): Type | null {
    let args = new IdList<Type>();
    const count = forms.layout.families.width(forms.program, id);
    const reads = readRecord(forms.program, forms.layout.families.source, id);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (reads) {
            const storage = fieldType(tree, forms, id, i);
            if (storage === null) {
                return null;
            }
            args.append(tree.types.add(storage));
            continue;
        }
        const stored = forms.layout.families.storageArgument(forms.program, id, i);
        if (forms.layout.pointerView(id, i)) {
            const referent = readArgument(tree, forms, stored);
            if (referent === null) {
                return null;
            }
            args.append(tree.types.add(referent));
            continue;
        }
        if (forms.program.types.kind(stored).same(kindStaticValue)) {
            const constant = nativeArgument(tree, forms, stored);
            if (constant === null) {
                return null;
            }
            args.append(tree.types.add(constant));
            continue;
        }
        const child = valueRow(tree, forms, stored);
        if (child === null) {
            return null;
        }
        args.append(child);
    }
    let applied = spelling;
    applied.readFields = reads;
    applied.actuals = tree.types.run(args);
    return applied;
}

export function choiceType(tree: mut<Tree>, forms: Forms, id: TypeId, loan: boolean): Type | null {
    const path = forms.layout.structs.unions.path(forms.program, id, loan);
    tree.usage.name(path);
    let choice = new Type(path, null, null, null);
    const lifetime = loan ? carriesAddress(forms, id) : forms.layout.lifetime(id);
    choice.lifetimes = lifetime ? 1 : 0;
    return forms.layout.families.applied(id) ? appliedType(tree, forms, id, choice) : choice;
}

function buildValue(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    const program: borrow<Program> = forms.program;
    // A closed constructor is interned with its captured arguments.
    // Its type witness is never read, evaluated or stored as data.
    if (program.types.kind(id).same(kindTypeConstructor)) {
        return constructorType(tree, forms, null, null, id);
    }
    const carrier = program.types.carrier(id);
    if (carrier !== null) {
        return machineType(tree, forms, carrier);
    }
    const kind = program.types.storageKind(id);
    if (kind.same(kindInterface)) {
        return objectType(tree, forms, id, true);
    }
    if (kind.same(kindCallable)) {
        const path = arrowPath(id);
        tree.usage.name(path);
        let arrow = new Type(path, null, null, null);
        arrow.lifetimes = forms.layout.environments.borrows(id) ? 1 : 0;
        return arrow;
    }
    if (tagged(program, id)) {
        const choice = choiceType(tree, forms, id, false);
        if (choice === null || !nullable(program, id)) {
            return choice;
        }
        return new Type("Option", tree.types.add(choice), null, null);
    }
    const arm = optionalPayload(program, id);
    if (arm !== null) {
        const payload = armType(tree, forms, arm);
        if (payload === null) {
            return null;
        }
        return new Type("Option", tree.types.add(payload), null, null);
    }
    const wrapper = resource(forms, id);
    if (wrapper !== null) {
        const inside = valueRow(tree, forms, program.types.argument(id, 0));
        if (inside === null) {
            return null;
        }
        return new Type(wrapper, inside, null, null);
    }
    if (program.fieldsOf(id) !== null || program.classLayout(id) !== null) {
        const path = forms.layout.structs.path(id);
        tree.usage.name(path);
        if (forms.layout.families.applied(id)) {
            let applied = new Type(path, null, null, null);
            applied.lifetimes = forms.layout.lifetimeCount(id);
            const from = tree.sourceModule;
            if (
                from !== null &&
                forms.layout.selection.facts.names.applicationAlias(id, new Id<ModuleKey>(from)) !== null
            ) {
                applied.application = forms.layout.structs.application(id, true);
            }
            const built = appliedType(tree, forms, id, applied);
            return built !== null && nativeOwner(program, id)
                ? new Type("tsonic_runtime::Native", tree.types.add(built), null, null)
                : built;
        }
        let item = new Type(path, null, null, null);
        item.lifetimes = forms.layout.lifetimeCount(id);
        return nativeOwner(program, id) ? new Type("tsonic_runtime::Native", tree.types.add(item), null, null) : item;
    }
    if (!kind.same(kindList) && !kind.same(kindArray) && !kind.same(kindSlice)) {
        return scalarType(kind);
    }
    const item = valueRow(tree, forms, program.types.argument(id, 0));
    if (item === null) {
        return null;
    }
    if (kind.same(kindSlice)) {
        return new Type("slice", item, null, null);
    }
    if (kind.same(kindArray)) {
        const size = program.types.size(program.types.extent(id));
        if (size === null) {
            return null;
        }
        return new Type("", item, size, null);
    }
    return new Type("Vec", item, null, null);
}

export function contentType(tree: mut<Tree>, forms: Forms, id: TypeId, mode: PassingMode, bound: boolean): Type | null {
    let type = representationOf(tree, forms, id, mode);
    if (type !== null) {
        type.bound = bound;
    }
    return type;
}

function representationOf(tree: mut<Tree>, forms: Forms, id: TypeId, mode: PassingMode): Type | null {
    if (mode.read() && forms.program.types.kind(id).same(kindUnion)) {
        const only = optionalPayload(forms.program, id);
        const payload = only === null ? choiceType(tree, forms, id, true) : lentArm(tree, forms, only);
        if (payload === null || !nullable(forms.program, id)) {
            return payload;
        }
        return new Type("Option", tree.types.add(payload), null, null);
    }
    if (mode.read() && forms.layout.sliced(id)) {
        let view = new Type(readPath(forms.layout.structs, id), null, null, null);
        view.lifetimes = 1;
        return view;
    }
    if (mode.read() && forms.program.types.kind(id).same(kindInterface)) {
        const object = objectType(tree, forms, id, false);
        const inner = tree.types.add(object);
        return new Type("&", inner, null, null);
    }
    if (mode.read() && forms.program.types.kind(id).same(kindString)) {
        return new Type("&", tree.types.add(new Type("str", null, null, null)), null, null);
    }
    const storage = valueRow(tree, forms, id);
    if (storage === null) {
        return null;
    }
    const value = tree.types.at(storage);
    if (!forms.layout.pointer(id, mode)) {
        return value;
    }
    const inner = value.inner;
    const row = value.name === "tsonic_runtime::Native" && inner !== null ? inner : storage;
    return new Type(mode.mutable() ? "&mut" : "&", row, null, null);
}

export function lentType(tree: mut<Tree>, type: Type, lending: Lending, names: LentNames): Type {
    const inside = names.content;
    let lent = type;
    lent.bound = names.bound();
    lent.address = names.address !== 0;
    lent.content = inside === null || inside !== 0;
    lent.letter = names.address;
    lent.inside = inside ?? 0;
    lent.declared = lending.count();
    if (inside === null) {
        lent.names = namesOf(tree, lending, names);
    }
    return lent;
}

export function namesOf(tree: mut<Tree>, lending: Lending, names: LentNames): uint32 {
    const first = tree.lifetimes.count();
    for (let i: uint32 = 0; i < names.count; i += 1) {
        tree.lifetimes.append(lending.name(names.first + i));
    }
    return first;
}

// An open read field is an address even for an application whose scalar
// could have been passed by value at a closed, non-generic boundary.
export function borrowedRecordField(forms: Forms, owner: TypeId, position: uint32): boolean {
    if (!readRecord(forms.program, forms.layout.families.source, owner)) {
        return false;
    }
    const pattern = forms.layout.families.source.record(owner);
    return pattern !== null && forms.program.types.open(forms.program.types.argument(pattern.pattern, position));
}

export function borrowedScalar(forms: Forms, owner: TypeId, position: uint32): boolean {
    if (!borrowedRecordField(forms, owner, position)) {
        return false;
    }
    const child = forms.program.types.argument(owner, position);
    return scalarType(forms.program.types.kind(child)) !== null && !forms.layout.pointer(child, readPassing);
}

export function fieldType(tree: mut<Tree>, forms: Forms, owner: TypeId, position: uint32): Type | null {
    const fields = forms.program.fieldsOf(owner);
    if (fields === null) {
        return null;
    }
    const key = forms.program.at(fields, position);
    const field = forms.program.field(key);
    let type = contentType(tree, forms, field.type, field.content, false);
    if (type === null) {
        return null;
    }
    if (borrowedScalar(forms, owner, position)) {
        type = new Type("&", tree.types.add(type), null, null);
    }
    if (forms.layout.selection.independentField(key)) {
        type.permanent = true;
        return type;
    }
    if (forms.layout.lifetimeCount(owner) < 2) {
        return type;
    }
    const names = fieldLifetimes(forms.program, forms.layout, owner, position);
    type.letter = names.address === 0 ? names.first : names.address;
    type.inside = names.first;
    if (names.count > 1) {
        type.names = tree.lifetimes.count();
        for (let i: uint32 = 0; i < names.count; i += 1) {
            tree.lifetimes.append(names.first + i);
        }
    }
    return type;
}

export function carriesAddress(forms: Forms, id: TypeId): boolean {
    return forms.layout.viewAddress(id);
}

export function lentArm(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    if (forms.program.types.kind(id).same(kindString)) {
        return representationOf(tree, forms, id, readPassing);
    }
    if (forms.layout.sliced(id)) {
        let view = new Type(readPath(forms.layout.structs, id), null, null, null);
        view.lifetimes = 1;
        return view;
    }
    if (!forms.layout.pointer(id, readPassing)) {
        return valueType(tree, forms, id);
    }
    const payload = forms.program.types.kind(id).same(kindInterface)
        ? objectType(tree, forms, id, false)
        : valueType(tree, forms, id);
    if (payload === null) {
        return null;
    }
    return new Type("&", tree.types.add(payload), null, null);
}

// Selection has validated the grammar. Preserve the syntax in
// <Owner as Trait<Argument>>::member and escape only identifiers.
export function rustPath(tree: mut<Tree>, path: string): string {
    const length = unitLength(path);
    let start: uint32 = 0;
    let result = "";
    for (let at: uint32 = 0; at <= length;) {
        const code = at === length ? null : scalarAt(path, at);
        if (code !== null && code !== 58 && code !== 60 && code !== 62 && code !== 44 && code !== 32) {
            at += unitWidth(code);
            continue;
        }
        if (start !== at) {
            const word = sliceUnits(path, start, at) ?? "";
            const root = word === "crate" || word === "self" || word === "Self" || word === "super";
            const separator = word === "as" && start !== 0 && startsAt(path, start - 1, " as ");
            if (startsAt(path, start, "alloc::") && (start === 0 || !startsAt(path, start - 1, ":"))) {
                tree.usesAlloc = true;
            }
            result = concat(result, root || separator ? word : identifier(word));
        }
        if (code === null) {
            break;
        }
        result = concat(result, sliceUnits(path, at, at + 1) ?? "");
        at += 1;
        start = at;
    }
    return result;
}

function pointerType(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | ReleaseScope | null,
    open: TypeId,
    id: TypeId,
): Type {
    let args = new IdList<Type>();
    for (let i: uint32 = 0; i < forms.program.types.parameterCount(id); i += 1) {
        const closed = forms.program.types.parameterType(id, i);
        const written = forms.program.types.parameterType(open, i);
        const storage = contentType(tree, forms, closed, forms.program.types.parameterAccess(id, i), false);
        if (storage === null) {
            throw new Error("Missing input of a stored function pointer");
        }
        const input = argument(tree, forms, scope, written, closed);
        const passed = forms.layout.families.callbackScalar(id, i)
            ? new Type("&", tree.types.add(input), null, null)
            : wrapped(tree, storage, input);
        args.append(tree.types.add(passed));
    }
    if (valueExecutor(forms.layout.selection, id)) {
        const executor = executorReference(tree, forms.layout.executorPath());
        if (executor === null) {
            throw new Error("Missing executor of a stored function pointer");
        }
        args.append(tree.types.add(executor));
    }
    const output = forms.program.types.resultType(id);
    const result = contentType(tree, forms, output, resultPassing(forms.program.types.resultBinding(id).access), false);
    if (result === null) {
        throw new Error("Missing result of a stored function pointer");
    }
    const writtenResult = forms.program.types.resultType(open);
    let value = result;
    if (forms.program.types.open(writtenResult)) {
        const inner = argument(tree, forms, scope, writtenResult, output);
        value = wrapped(tree, result, inner);
    }
    let pointer = new Type(
        forms.layout.arrow(forms.program, id).plain ? "fn" : "try-fn",
        tree.types.add(value),
        null,
        null,
    );
    pointer.actuals = tree.types.run(args);
    return pointer;
}

function marker(tree: mut<Tree>, id: TypeId): Type {
    const unit = tree.types.add(new Type("()", null, null, null));
    return new Type("", unit, id.position + 1, null);
}

export function constructorWitness(tree: mut<Tree>, id: TypeId, captures: IdList<Type>): Type {
    const key = marker(tree, id);
    if (captures.count() === 0) {
        return key;
    }
    let tuple = new Type("tuple", null, null, null);
    let actuals = new IdList<Type>();
    actuals.append(tree.types.add(key));
    for (let i: uint32 = 0; i < captures.count(); i += 1) {
        actuals.append(captures.at(i));
    }
    tuple.actuals = tree.types.run(actuals);
    return tuple;
}

// Use the very same marker and capture order in a call, a class argument
// and the corresponding implementation of the type constructor.
function constructorType(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | ReleaseScope | null,
    open: TypeId | null,
    id: TypeId,
): Type {
    const head = forms.layout.families.constructors.marker(id);
    if (head === null) {
        return marker(tree, id);
    }
    const template = forms.program.types.constructorInfo(id).template;
    const source = open === null ? null : forms.program.types.constructorInfo(open).template;
    let captures = new IdList<Type>();
    for (let i: uint32 = 0; i < forms.program.types.argumentCount(template); i += 1) {
        const actual = forms.program.types.argument(template, i);
        if (!is<BoundEntry>(forms.program.types.at(actual).shape)) {
            const written = source === null ? null : forms.program.types.argument(source, i);
            const type = argument(tree, forms, scope, written, actual);
            captures.append(tree.types.add(type));
        }
    }
    return constructorWitness(tree, head, captures);
}

function projection(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | ReleaseScope | null,
    application: Application,
    id: TypeId,
): Type | null {
    const head = forms.program.types.at(application.head).shape;
    if (!is<Variable>(head)) {
        return null;
    }
    const slot = is<Id<InstanceKey>>(scope)
        ? forms.layout.families.binder(forms.program, scope, application.head)
        : head.position;
    if (slot === null) {
        return null;
    }
    const actual =
        scope === null
            ? forms.layout.families.constructors.field(forms.program, head)
            : is<Id<InstanceKey>>(scope)
              ? routineSubject(forms.program, forms.layout.selection, scope).actual(forms.program, slot)
              : forms.layout.families.storageArgument(
                    forms.program,
                    is<ReleaseScope>(scope) ? scope.owner : scope,
                    slot,
                );
    if (actual === null || forms.layout.families.constructors.marker(actual) === null) {
        return null;
    }
    const template = forms.program.types.constructorInfo(actual).template;
    let items = new IdList<Type>();
    for (let i: uint32 = 0; i < application.actuals.count; i += 1) {
        const open = forms.program.types.argument(application.actuals, i);
        let closed = open;
        for (let j: uint32 = 0; j < forms.program.types.argumentCount(template); j += 1) {
            const field = forms.program.types.argument(template, j);
            const entry = forms.program.types.at(field).shape;
            if (is<BoundEntry>(entry) && entry.position === i) {
                closed = forms.program.types.argument(id, j);
                break;
            }
        }
        const item = argument(tree, forms, scope, open, closed);
        items.append(tree.types.add(item));
    }
    let projected = new Type(concat(parameter(slot).name, "::Of"), null, null, null);
    projected.actuals = tree.types.run(items);
    return projected;
}

export function parameter(index: uint32): Type {
    const letter = sliceUnits("TUVWXYZABCDEFGHIJKLMNOPQRS", index, index + 1);
    return new Type(letter === null ? concat("T", decimal(index)) : letter, null, null, null);
}

export function readParameter(index: uint32): Type {
    return new Type(concat("Read", parameter(index).name), null, null, null);
}

export function readType(bounds: Bounds, id: InstanceId, position: uint32): Type | null {
    const name = parameter(position).name;
    if (bounds.projectsRead(id, position)) {
        return new Type(concat(name, "::View"), null, null, null);
    }
    return bounds.addsRead(id, position) ? readParameter(position) : null;
}

function parameterSlot(
    forms: Forms,
    scope: InstanceId | TypeId | ReleaseScope | null,
    shape: Variable,
    open: TypeId,
): uint32 | null {
    if (scope === null) {
        return shape.position;
    }
    if (is<Id<InstanceKey>>(scope)) {
        return forms.layout.families.binder(forms.program, scope, open);
    }
    if (is<ReleaseScope>(scope)) {
        return forms.layout.families.fixedRelease(forms.program, scope.owner, shape.position) ? null : shape.position;
    }
    const record = forms.program.types.kind(scope).same(kindRecord);
    if (record || forms.program.types.kind(scope).same(kindUnion)) {
        const source: borrow<Definitions> = forms.layout.families.source;
        const family = record ? source.record(scope) : source.union(scope);
        if (family !== null) {
            for (let i: uint32 = 0; i < rowCount(family.parameters); i += 1) {
                if (rowAt(family.parameters, i).type.same(open)) {
                    return i;
                }
            }
        }
        throw new Error("Missing parameter of Rust family");
    }
    if (forms.program.types.kind(scope).same(kindNominal)) {
        // A field belongs to the declaration. A release routine can have a
        // narrower choice of binders without changing that declaration.
        return shape.position;
    }
    const contract = forms.program.types.at(scope).shape;
    if (is<InterfaceType>(contract)) {
        if (shape.declaration.same(contract.declaration)) {
            return shape.position;
        }
        for (let i: uint32 = 0; i < contract.actuals.count; i += 1) {
            if (open.same(forms.program.types.argument(contract.actuals, i))) {
                return i;
            }
        }
    }
    throw new Error("Missing parameter of Rust contract");
}

export function argument(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | ReleaseScope | null,
    open: TypeId | null,
    id: TypeId,
): Type {
    if (open !== null) {
        if (!forms.program.types.at(open).open && !open.same(id)) {
            return argument(tree, forms, scope, null, open);
        }
        const shape = forms.program.types.at(open).shape;
        if (is<Variable>(shape) && !shape.asked) {
            const slot = parameterSlot(forms, scope, shape, open);
            if (slot !== null) {
                return parameter(slot);
            }
        }
        if (scope !== null && is<Id<InstanceKey>>(scope) && forms.program.types.kind(open).same(kindUnion)) {
            const joined = joinedType(tree, forms, scope, open);
            if (joined !== null) {
                return joined;
            }
        }
        if (is<ConstructorType>(shape)) {
            return constructorType(tree, forms, scope, open, id);
        }
        if (is<Application>(shape)) {
            const projected = projection(tree, forms, scope, shape, id);
            if (projected !== null) {
                return projected;
            }
        }
        const kind = forms.program.types.kind(open);
        if (
            kind.same(kindCallable) &&
            forms.program.types.open(open) &&
            forms.layout.arrow(forms.program, id).pointer
        ) {
            return pointerType(tree, forms, scope, open, id);
        }
        const present = optionalPayload(forms.program, open);
        const closed = optionalPayload(forms.program, id);
        if (present !== null && closed !== null) {
            const child = argument(tree, forms, scope, present, closed);
            return new Type("Option", tree.types.add(child), null, null);
        }
        if (kind.same(kindArray)) {
            const element = argument(
                tree,
                forms,
                scope,
                forms.program.types.argument(open, 0),
                forms.program.types.argument(id, 0),
            );
            const term = forms.program.types.extent(open);
            const number = forms.program.types.at(term).shape;
            if (is<Variable>(number) && !number.asked) {
                const slot = parameterSlot(forms, scope, number, term);
                if (slot !== null) {
                    return new Type("", tree.types.add(element), parameter(slot).name, null);
                }
            }
            const extent = forms.program.types.size(forms.program.types.extent(id));
            return new Type("", tree.types.add(element), extent, null);
        }
        if (kind.same(kindList) || kind.same(kindSlice)) {
            const child = argument(
                tree,
                forms,
                scope,
                forms.program.types.argument(open, 0),
                forms.program.types.argument(id, 0),
            );
            return new Type(kind.same(kindSlice) ? "slice" : "Vec", tree.types.add(child), null, null);
        }
        const carrier = forms.program.types.carrier(open);
        if (carrier !== null && forms.program.types.open(open)) {
            const closedCarrier = forms.program.types.carrier(id);
            if (closedCarrier === null || !carrier.kind.same(closedCarrier.kind)) {
                throw new Error("Rust carrier shape disagrees with its declared type");
            }
            const child = argument(tree, forms, scope, carrier.element, closedCarrier.element);
            if (carrier.kind.same(carrierWord)) {
                return new Type("tsonic_runtime::atomic::Cell", tree.types.add(child), null, null);
            }
            const block = representation(
                tree,
                closedCarrier,
                forms.program.types.kind(closedCarrier.element),
                child,
                false,
            );
            if (block === null) {
                throw new Error("Missing Rust block element");
            }
            return block;
        }
        if (
            (kind.same(kindUnion) || kind.same(kindRecord) || kind.same(kindNominal)) &&
            forms.layout.families.applied(id)
        ) {
            const actuals = typeArguments(tree, forms, scope, open, id);
            const value = nominalApplication(tree, forms, id, actuals);
            return kind.same(kindUnion) && nullable(forms.program, id)
                ? new Type("Option", tree.types.add(value), null, null)
                : value;
        }
    }
    const value = forms.program.types.kind(id).same(kindStaticValue)
        ? nativeArgument(tree, forms, id)
        : valueType(tree, forms, id);
    if (value === null) {
        throw new Error("Missing Rust type argument");
    }
    return value;
}

export function nominalApplication(tree: mut<Tree>, forms: Forms, id: TypeId, actuals: Run<Type>): Type {
    const choice = forms.program.types.kind(id).same(kindUnion);
    const path = choice ? forms.layout.structs.unions.path(forms.program, id, false) : forms.layout.structs.path(id);
    tree.usage.name(path);
    let value = new Type(path, null, null, null);
    value.actuals = actuals;
    value.readFields = readRecord(forms.program, forms.layout.families.source, id);
    value.lifetimes = choice ? (forms.layout.lifetime(id) ? 1 : 0) : forms.layout.lifetimeCount(id);
    return value;
}

function viewArgument(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | ReleaseScope | null,
    open: TypeId | null,
    stored: TypeId,
): Type | null {
    if (open === null || !forms.program.types.open(open)) {
        return readArgument(tree, forms, stored);
    }
    if (is<Id<InstanceKey>>(scope)) {
        const slot = forms.layout.families.binder(forms.program, scope, open);
        if (slot === null) {
            return null;
        }
        const head = forms.layout.families.groups().instance(scope);
        const owner = forms.program.instance(scope).application.owner;
        if (owner !== null && forms.layout.families.readSlot(owner, slot) !== null) {
            return readParameter(slot);
        }
        return readType(forms.layout.families.bounds, head, slot);
    }
    const shape = forms.program.types.at(open).shape;
    if (scope !== null && is<Variable>(shape)) {
        const families: borrow<Families> = forms.layout.families;
        const owner = is<ReleaseScope>(scope) ? scope.owner : scope;
        if (families.readSlot(owner, shape.position) !== null) {
            return readParameter(shape.position);
        }
        if (is<ReleaseScope>(scope) && families.fixedRelease(forms.program, owner, shape.position)) {
            return readArgument(tree, forms, stored);
        }
        if (families.fieldReads.projects(families.groups().type(owner).position, shape.position)) {
            return new Type(concat(parameter(shape.position).name, "::View"), null, null, null);
        }
    }
    return null;
}

export function typeArguments(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | ReleaseScope | null,
    open: TypeId | null,
    id: TypeId,
): Run<Type> {
    let args = new IdList<Type>();
    const count = forms.layout.families.width(forms.program, id);
    const declared = forms.layout.families.arity(forms.program, id);
    const reads = readRecord(forms.program, forms.layout.families.source, id);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (reads) {
            const storage = fieldType(tree, forms, id, i);
            if (storage === null) {
                throw new Error("Missing read field storage");
            }
            const origin = open === null ? null : forms.program.types.argument(open, i);
            let field = storage;
            if (origin !== null && forms.program.types.open(origin)) {
                const actual = forms.program.types.argument(id, i);
                const shape = forms.program.types.at(origin).shape;
                if (!is<Variable>(shape) || parameterSlot(forms, scope, shape, origin) !== null) {
                    const value = argument(tree, forms, scope, origin, actual);
                    let reference = new Type("&", tree.types.add(value), null, null);
                    reference.letter = field.letter;
                    reference.inside = field.inside;
                    reference.names = field.names;
                    reference.permanent = field.permanent;
                    field = reference;
                }
            }
            args.append(tree.types.add(field));
            continue;
        }
        const source = forms.layout.families.readOwner(id, i) ?? i;
        const origin =
            open === null || source >= declared
                ? null
                : forms.layout.families.argument(forms.program, id, open, source);
        const stored = forms.layout.families.storageArgument(forms.program, id, i);
        const read = forms.layout.pointerView(id, i) ? viewArgument(tree, forms, scope, origin, stored) : null;
        const actual = read ?? argument(tree, forms, scope, origin, stored);
        args.append(tree.types.add(actual));
    }
    return tree.types.run(args);
}

export function wrapped(tree: mut<Tree>, storage: Type, value: Type): Type {
    const source = storage.inner;
    const child = value.inner;
    if (storage.name === "Option" && value.name === "Option" && source !== null && child !== null) {
        const inner = tree.types.at(source);
        if (inner.name === "&" || inner.name === "&mut") {
            const address = new Type(inner.name, child, null, null);
            return new Type("Option", tree.types.add(address), null, null);
        }
        const present = tree.types.at(child);
        if (inner.actuals !== null && present.actuals !== null) {
            const applied = wrapped(tree, inner, present);
            return new Type("Option", tree.types.add(applied), null, null);
        }
    }
    if (storage.actuals !== null && value.actuals !== null) {
        let applied = storage;
        applied.actuals = value.actuals;
        applied.application = value.application;
        return applied;
    }
    return storage.name === "&" || storage.name === "&mut"
        ? new Type(storage.name, tree.types.add(value), null, null)
        : value;
}

export function joinArms(forms: Forms, type: TypeId): IdList<TypeRow> {
    let items = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < forms.program.types.memberCount(type); i += 1) {
        const item = forms.program.types.member(type, i);
        if (!absence(forms.program, item)) {
            items.append(item);
        }
    }
    return move(items);
}

export function joinContract(tree: mut<Tree>, forms: Forms, row: uint32): Type {
    const joins: borrow<Joins> = forms.layout.families.joins;
    const owner = joins.owners.at(row);
    const members = joinArms(forms, joins.patterns.at(row));
    let args = new IdList<Type>();
    for (let i: uint32 = 0; i < members.count(); i += 1) {
        const arm = members.at(i);
        const slot = forms.layout.families.binder(forms.program, owner, arm);
        const ty = slot === null ? valueType(tree, forms, arm) : parameter(slot);
        if (ty === null) {
            throw new Error("Missing type of a joined arm");
        }
        args.append(tree.types.add(ty));
    }
    const name = concat("crate::tsonic_types::", rowAt(forms.layout.structs.joins, row));
    tree.usage.name(name);
    let result = new Type(name, null, null, null);
    result.actuals = tree.types.run(args);
    return result;
}

function joinedType(tree: mut<Tree>, forms: Forms, id: InstanceId, pattern: TypeId): Type | null {
    const index = forms.layout.families.joins.lookup(forms.program, id, pattern);
    if (index === null) {
        return null;
    }
    const contract = joinContract(tree, forms, index);
    const payload = new Type("associated-payload", tree.types.add(contract), null, null);
    return nullable(forms.program, pattern) ? new Type("Option", tree.types.add(payload), null, null) : payload;
}
