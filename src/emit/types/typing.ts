import type { Layout } from "../../layout/layout.js";
import type { borrow, mut } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Program } from "@program/rows/program";
import { arrowPath } from "../../selection/names.js";
import { concat, decimal } from "../../platform/format.js";
import { readPath, viewPath } from "../../layout/view.js";
import { kindStaticValue, kindUInt32, kindString, kindUnion, kindTask, kindSequence, kindAsyncSequence, kindInterface, kindCallable, kindShared, kindWeak, kindGuard, kindMutex, kindAtomic, hasEntries, kindSet, kindArray, kindList, kindSlice } from "@types/domains/domains";
import { readPassing } from "@types/rows/type-rows";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { structPath } from "../../layout/class.js";
import { pointer } from "../../layout/loan.js";
import { loanPath, nullable, onlyArm, tagged, unionPath } from "../../layout/union.js";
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
    if (kind.same(kindTask)) return "tsonic_runtime::task::Task";
    if (kind.same(kindSequence)) return "tsonic_runtime::sequence::Sequence";
    if (kind.same(kindAsyncSequence)) return "tsonic_runtime::sequence::AsyncSequence";
    if (kind.same(kindAtomic)) return "tsonic_runtime::atomic::Atomic";
    if (kind.same(kindMutex)) return "tsonic_runtime::mutex::Mutex";
    if (kind.same(kindGuard)) return "tsonic_runtime::mutex::Guard";
    if (!kind.same(kindShared) && !kind.same(kindWeak)) return null;
    const cross = forms.layout.owners.cross(forms.program.types.argument(id, 0));
    if (kind.same(kindShared)) return cross ? "tsonic_runtime::shared::Concurrent" : "tsonic_runtime::shared::Local";
    return cross ? "tsonic_runtime::shared::ConcurrentWeak" : "tsonic_runtime::shared::LocalWeak";
}

export function armType(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    const value = valueType(tree, forms, id);
    if (value === null || !forms.layout.boxes.has(id)) return value;
    return new Type("tsonic_runtime::Block", tree.types.add(value), null, null);
}

// One representation at a Rust generic boundary, whether the owner
// of the application is a class alias or a function.
export function nativeArgument(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    if (forms.program.types.kind(id).same(kindStaticValue)) {
        const value = forms.program.types.staticValue(id);
        if (!value.kind.same(kindUInt32)) return null;
        return new Type(decimal(value.bits.low), null, null, null);
    }
    if (forms.program.types.kind(id).same(kindString)) return new Type("String", null, null, null);
    return valueType(tree, forms, id);
}

export function valueType(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    const program: borrow<Program> = forms.program;
    const kind = program.types.kind(id);
    if (kind.same(kindInterface)) return new Type(concat("Box<dyn ", concat(viewPath(id), ">")), null, null, null);
    if (kind.same(kindCallable)) return new Type(arrowPath(id), null, null, null);
    if (tagged(program, id)) {
        const choice = new Type(unionPath(id), null, null, null);
        if (!nullable(program, id)) return choice;
        return new Type("Option", tree.types.add(choice), null, null);
    }
    const arm = onlyArm(program, id);
    if (arm !== null) {
        const payload = armType(tree, forms, arm);
        if (payload === null) return null;
        return new Type("Option", tree.types.add(payload), null, null);
    }
    const wrapper = resource(forms, id);
    if (wrapper !== null) {
        const inside = valueType(tree, forms, program.types.argument(id, 0));
        if (inside === null) return null;
        return new Type(wrapper, tree.types.add(inside), null, null);
    }
    if (hasEntries(kind)) {
        const key = valueType(tree, forms, program.types.argument(id, 0));
        if (key === null) return null;
        const first = tree.types.add(key);
        if (kind.same(kindSet)) return new Type("tsonic_runtime::map::Set", first, null, null);
        const value = valueType(tree, forms, program.types.argument(id, 1));
        if (value === null) return null;
        return new Type("tsonic_runtime::map::Map", first, null, tree.types.add(value));
    }
    if (program.rows.fieldsOf(id) !== null || program.rows.classLayout(id) !== null) return new Type(structPath(id), null, null, null);
    if (!kind.same(kindList) && !kind.same(kindArray) && !kind.same(kindSlice)) return scalarType(kind);
    const item = valueType(tree, forms, program.types.argument(id, 0));
    if (item === null) return null;
    if (kind.same(kindSlice)) return new Type("slice", tree.types.add(item), null, null);
    if (kind.same(kindArray)) {
        const size = program.types.size(program.types.extent(id));
        if (size === null) return null;
        return new Type("", tree.types.add(item), size, null);
    }
    return new Type("Vec", tree.types.add(item), null, null);
}

export function contentType(tree: mut<Tree>, forms: Forms, id: TypeId, mode: PassingMode, input: boolean): Type | null {
    if (mode.read() && forms.program.types.kind(id).same(kindUnion)) {
        const only = onlyArm(forms.program, id);
        const payload = only === null ? new Type(loanPath(id), null, null, null) : lentArm(tree, forms, only);
        if (payload === null || !nullable(forms.program, id)) return payload;
        return new Type("Option", tree.types.add(payload), null, null);
    }
    if (mode.read() && forms.layout.sliced(id)) return new Type(readPath(id), null, null, null);
    if (mode.read() && forms.program.types.kind(id).same(kindInterface)) {
        const name = viewPath(id);
        const object = input ? concat("(dyn ", concat(name, " + 'static)")) : concat("dyn ", name);
        const inner = tree.types.add(new Type(object, null, null, null));
        return new Type(input ? "&" : "*const", inner, null, null);
    }
    const type = valueType(tree, forms, id);
    if (type === null || !pointer(forms.program, id, mode, forms.layout)) return type;
    if (input) return new Type(mode.mutable() ? "&mut" : "&", tree.types.add(type), null, null);
    return new Type(mode.mutable() ? "*mut" : "*const", tree.types.add(type), null, null);
}

// NonNull gives Option the null niche, including for trait objects.
export function lentArm(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    if (forms.layout.sliced(id)) return new Type(readPath(id), null, null, null);
    if (!pointer(forms.program, id, readPassing, forms.layout)) return valueType(tree, forms, id);
    const payload = forms.program.types.kind(id).same(kindInterface)
        ? new Type(concat("dyn ", viewPath(id)), null, null, null) : valueType(tree, forms, id);
    if (payload === null) return null;
    return new Type("core::ptr::NonNull", tree.types.add(payload), null, null);
}
