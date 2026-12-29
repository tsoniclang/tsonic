import { optionalPayload } from "@program/types/type-contents";
import { Id } from "@base/identity/id";
import type { Layout } from "../../layout/layout.js";
import { type borrow, is, type mut } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Program } from "@program/rows/program";
import { arrowPath } from "../../selection/names.js";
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
    kindShared,
    kindWeak,
    kindGuard,
    kindMutex,
    kindAtomic,
    hasEntries,
    kindSet,
    kindArray,
    kindList,
    kindSlice,
} from "@types/domains/domains";
import { readPassing } from "@types/rows/type-rows";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { nativeOwner, pointerClass } from "../../layout/class.js";
import { pointer } from "../../layout/loan.js";
import { loanPath, nullable, tagged, unionPath } from "../../layout/union.js";
import { Word, type Carrier } from "@types/rows/carrier";
import { representation, wordType } from "../../machine/instruction.js";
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
        return forms.layout.application ? "crate::tsonic_driver::Task" : "tsonic_runtime::task::Task";
    }
    if (kind.same(kindSequence)) {
        return "tsonic_runtime::sequence::Sequence";
    }
    if (kind.same(kindAsyncSequence)) {
        return "tsonic_runtime::sequence::AsyncSequence";
    }
    if (kind.same(kindMutex)) {
        return "tsonic_runtime::mutex::Mutex";
    }
    if (kind.same(kindGuard)) {
        return "tsonic_runtime::mutex::Guard";
    }
    if (!kind.same(kindShared) && !kind.same(kindWeak)) {
        return null;
    }
    const cross = forms.layout.owners.cross(forms.program.types.argument(id, 0));
    if (kind.same(kindShared)) {
        return cross ? "tsonic_runtime::shared::Concurrent" : "tsonic_runtime::shared::Local";
    }
    return cross ? "tsonic_runtime::shared::ConcurrentWeak" : "tsonic_runtime::shared::LocalWeak";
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
    const address = is<Word>(row.kind) && pointerClass(program, row.element);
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
        return new Type(path, null, null, null);
    }
    if (tagged(program, id)) {
        const choice = new Type(unionPath(id), null, null, null);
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
    if (kind.same(kindAtomic)) {
        const payload = program.types.argument(id, 0);
        const payloadKind = program.types.kind(payload);
        if (!pointerClass(program, payload)) {
            return wordType(tree, payloadKind, null);
        }
        const type = nativeArgument(tree, forms, program.types.argument(payload, 0));
        return type === null ? null : wordType(tree, payloadKind, type);
    }
    const wrapper = resource(forms, id);
    if (wrapper !== null) {
        const inside = valueRow(tree, forms, program.types.argument(id, 0));
        if (inside === null) {
            return null;
        }
        return new Type(wrapper, inside, null, null);
    }
    if (hasEntries(kind)) {
        const first = valueRow(tree, forms, program.types.argument(id, 0));
        if (first === null) {
            return null;
        }
        if (kind.same(kindSet)) {
            return new Type("tsonic_runtime::map::Set", first, null, null);
        }
        const value = valueRow(tree, forms, program.types.argument(id, 1));
        if (value === null) {
            return null;
        }
        return new Type("tsonic_runtime::map::Map", first, null, value);
    }
    if (program.fieldsOf(id) !== null || program.classLayout(id) !== null) {
        const item = new Type(forms.layout.structs.path(id), null, null, null);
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

export function contentType(tree: mut<Tree>, forms: Forms, id: TypeId, mode: PassingMode, input: boolean): Type | null {
    if (mode.read() && forms.program.types.kind(id).same(kindUnion)) {
        const only = optionalPayload(forms.program, id);
        const payload = only === null ? new Type(loanPath(id), null, null, null) : lentArm(tree, forms, only);
        if (payload === null || !nullable(forms.program, id)) {
            return payload;
        }
        return new Type("Option", tree.types.add(payload), null, null);
    }
    if (mode.read() && forms.layout.sliced(id)) {
        return new Type(readPath(id), null, null, null);
    }
    if (mode.read() && forms.program.types.kind(id).same(kindInterface)) {
        const name = viewPath(id);
        const object = input ? concat("(dyn ", concat(name, " + 'static)")) : concat("dyn ", name);
        const inner = tree.types.add(new Type(object, null, null, null));
        return new Type(input ? "&" : "*const", inner, null, null);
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
    if (input) {
        return new Type(mode.mutable() ? "&mut" : "&", row, null, null);
    }
    return new Type(mode.mutable() ? "*mut" : "*const", row, null, null);
}

// NonNull gives Option the null niche, including for trait objects.
export function lentArm(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    if (forms.layout.sliced(id)) {
        return new Type(readPath(id), null, null, null);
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
    return new Type("core::ptr::NonNull", tree.types.add(payload), null, null);
}
