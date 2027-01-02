import { constructorType } from "./constructors.js";
import type { ModuleKey } from "@source/project";
import { IdList } from "@base/identity/list";
import { type Carrier, carrierWord } from "@types/rows/carrier";
import { optionalPayload } from "@program/types/type-contents";
import { Id } from "@base/identity/id";
import type { Layout } from "../../layout/layout.js";
import { fieldLifetimes } from "../../layout/layout.js";
import type { Lending, LentNames } from "../../layout/origins.js";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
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
} from "@types/domains/domains";
import { type PassingMode, type TypeId, readPassing } from "@types/rows/type-rows";
import { nativeOwner, pointerClass } from "../../layout/class.js";
import { nullable, tagged, readRecord } from "../../layout/union.js";
import { representation } from "../../layout/carrier.js";
import { scalarType } from "../../layout/shape.js";
import { Type } from "../../tree/type.js";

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
            const loan = contentType(tree, forms, stored, readPassing, false);
            const referent = loan === null ? null : loan.inner;
            if (referent === null) {
                return null;
            }
            args.append(referent);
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
export function borrowedScalar(forms: Forms, owner: TypeId, position: uint32): boolean {
    if (!readRecord(forms.program, forms.layout.families.source, owner)) {
        return false;
    }
    const pattern = forms.layout.families.source.record(owner);
    const child = forms.program.types.argument(owner, position);
    return (
        pattern !== null &&
        forms.program.types.open(forms.program.types.argument(pattern.pattern, position)) &&
        scalarType(forms.program.types.kind(child)) !== null &&
        !forms.layout.pointer(child, readPassing)
    );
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
