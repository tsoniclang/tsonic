import { carrierWord, type Carrier } from "@types/rows/carrier";
import { optionalPayload } from "@program/types/type-contents";
import { Id } from "@base/identity/id";
import type { Layout } from "../../layout/layout.js";
import type { borrow, mut, uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Program } from "@program/rows/program";
import { startsAt, sliceUnits, scalarAt, unitLength } from "@platform/strings";
import { unitWidth } from "@platform/text";
import { arrowPath, identifier } from "../../selection/names.js";
import { concat, decimal } from "../../platform/format.js";
import { readPath, viewPath } from "../../layout/view.js";
import {
    kindStaticValue,
    kindUInt32,
    kindString,
    kindUnion,
    kindTask,
    kindSequence,
    kindAsyncSequence,
    kindInterface,
    kindCallable,
    kindArray,
    kindList,
    kindSlice,
} from "@types/domains/domains";
import { readPassing, type PassingMode, type TypeId } from "@types/rows/type-rows";

import { nativeOwner, pointerClass } from "../../layout/class.js";
import { pointer } from "../../layout/loan.js";
import { absence, loanPath, nullable, tagged, unionPath } from "../../layout/union.js";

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
        if (!value.kind.same(kindUInt32)) {
            return null;
        }
        return new Type(decimal(value.bits.word3), null, null, null);
    }
    if (forms.program.types.kind(id).same(kindString)) {
        return new Type("String", null, null, null);
    }
    if (nativeOwner(forms.program, id)) {
        return new Type(forms.layout.structs.path(id), null, null, null);
    }
    return valueType(tree, forms, id);
}

// Row ids belong to this module. Only the value representation is
// independent of the input position and the passing mode.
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

function buildValue(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    const program: borrow<Program> = forms.program;
    const carrier = program.types.carrier(id);
    if (carrier !== null) {
        return machineType(tree, forms, carrier);
    }
    const kind = program.types.kind(id);
    if (kind.same(kindInterface)) {
        return new Type(concat("::std::boxed::Box<dyn ", concat(viewPath(id), ">")), null, null, null);
    }
    if (kind.same(kindCallable)) {
        const path = arrowPath(id);
        tree.usage.name(path);
        let arrow = new Type(path, null, null, null);
        arrow.lifetime = forms.layout.environments.borrows(id);
        return arrow;
    }
    if (tagged(program, id)) {
        const path = unionPath(id);
        tree.usage.name(path);
        let choice = new Type(path, null, null, null);
        choice.lifetime = forms.layout.carriesLoan(id);
        if (!nullable(program, id)) {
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
        let item = new Type(forms.layout.structs.path(id), null, null, null);
        item.lifetime = forms.layout.carriesLoan(id);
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
        if (only === null) {
            tree.usage.name(loanPath(id));
        }
        let payload = only === null ? new Type(loanPath(id), null, null, null) : lentArm(tree, forms, only);
        if (payload !== null && only === null) {
            payload.lifetime = carriesAddress(forms, id);
        }
        if (payload === null || !nullable(forms.program, id)) {
            return payload;
        }
        return new Type("Option", tree.types.add(payload), null, null);
    }
    if (mode.read() && forms.layout.sliced(id)) {
        let view = new Type(readPath(id), null, null, null);
        view.lifetime = true;
        return view;
    }
    if (mode.read() && forms.program.types.kind(id).same(kindInterface)) {
        const name = viewPath(id);
        const object = concat("(dyn ", concat(name, " + 'static)"));
        const inner = tree.types.add(new Type(object, null, null, null));
        return new Type("&", inner, null, null);
    }
    const storage = valueRow(tree, forms, id);
    if (storage === null) {
        return null;
    }
    const value = tree.types.at(storage);
    if (!pointer(forms.program, id, mode, forms.layout)) {
        return value;
    }
    const inner = value.inner;
    const row = value.name === "tsonic_runtime::Native" && inner !== null ? inner : storage;
    return new Type(mode.mutable() ? "&mut" : "&", row, null, null);
}

// Option<&T> retains the null niche, including for trait objects.
// A read union carries a reference to the value of its active payload.
// A union of scalar values has no borrowed storage to protect.
export function carriesAddress(forms: Forms, id: TypeId): boolean {
    if (forms.layout.sliced(id)) {
        return true;
    }
    if (!forms.program.types.kind(id).same(kindUnion)) {
        return false;
    }
    for (let i: uint32 = 0; i < forms.program.types.memberCount(id); i += 1) {
        const part = forms.program.types.member(id, i);
        if (absence(forms.program, part)) {
            continue;
        }
        if (forms.layout.sliced(part) || pointer(forms.program, part, readPassing, forms.layout)) {
            return true;
        }
    }
    return false;
}

export function lentArm(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    if (forms.layout.sliced(id)) {
        let view = new Type(readPath(id), null, null, null);
        view.lifetime = true;
        return view;
    }
    if (!pointer(forms.program, id, readPassing, forms.layout)) {
        return valueType(tree, forms, id);
    }
    const payload = forms.program.types.kind(id).same(kindInterface)
        ? new Type(concat("(dyn ", concat(viewPath(id), " + 'static)")), null, null, null)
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
