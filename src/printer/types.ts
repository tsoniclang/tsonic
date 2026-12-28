import { concat, decimal } from "../platform/format.js";
import type { Arrow } from "../tree/item.js";
import type { mut, uint32 } from "@platform/core";
import type { Tree } from "../tree/tree.js";
import type { Type } from "../tree/type.js";
import type { Writer } from "./writer.js";

export function printType(out: mut<Writer>, tree: Tree, type: Type): void {
    const inner = type.inner;
    const extent = type.extent;
    if (extent !== null && inner !== null) {
        if (extent === 0) {
            out.text("tsonic_runtime::Empty<");
            printType(out, tree, tree.types.at(inner));
            out.text(">");
            return;
        }
        out.text("[");
        printType(out, tree, tree.types.at(inner));
        out.text("; ");
        out.text(decimal(extent));
        out.text("]");
        return;
    }
    if (type.name === "native-walk" && inner !== null) {
        out.text("tsonic_runtime::sequence::Direct<impl tsonic_runtime::sequence::Walk<Item = ");
        printType(out, tree, tree.types.at(inner));
        out.text("> + use<>>");
        return;
    }
    if (type.name === "copied-bound" && inner !== null) {
        out.text("&'a ");
        printType(out, tree, tree.types.at(inner));
        return;
    }
    if (type.name === "slice" && inner !== null) {
        out.text("[");
        printType(out, tree, tree.types.at(inner));
        out.text("]");
        return;
    }
    if ((type.name === "optional-ref" || type.name === "optional-bound") && inner !== null) {
        const target = tree.types.at(inner).inner;
        out.text(type.name === "optional-ref" ? "Option<&" : "Option<&'a ");
        if (target !== null) printType(out, tree, tree.types.at(target));
        out.text(">");
        return;
    }
    const name = type.name === "borrowed-local" ? "tsonic_runtime::Borrowed" : type.name;
    if (out.surface && sequenceAlias(out, tree, type)) return;
    const spelling = out.surface ? published(tree, name) : name;
    out.text(spelling);
    if (inner === null) return;
    const generic = type.name !== "&'a" && type.name !== "&'a mut" && type.name !== "&" && type.name !== "&mut" && type.name !== "*const" && type.name !== "*mut";
    if (type.name === "tsonic_runtime::mutex::Guard" || type.name === "borrowed-local") out.text("<'_, ");
    else if (type.name === "tsonic_runtime::Borrowed") out.text("<'a, ");
    else out.text(generic ? "<" : " ");
    printType(out, tree, tree.types.at(inner));
    const second = type.second;
    if (second !== null) {
        out.text(", ");
        printType(out, tree, tree.types.at(second));
    }
    if (generic) out.text(">");
}

export function arrowType(out: mut<Writer>, tree: Tree, row: Arrow): void {
    out.text("pub type ");
    out.text(row.name);
    out.text(" = tsonic_runtime::function::Function<unsafe fn(*mut ()");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        out.text(", ");
        printType(out, tree, tree.types.at(tree.types.item(row.inputs, i)));
    }
    out.text(row.plain ? ") -> " : ") -> Result<");
    printType(out, tree, row.result);
    out.text(row.plain ? ">;" : ", tsonic_runtime::Failure>>;");
}

// The API describes a type by its public alias, even when the internal
// routine is re-exported directly. Match the whole type atom, never a prefix.
export function published(tree: Tree, name: string): string {
    for (let i: uint32 = 0; i < tree.publicNames.count(); i += 1) {
        const row = tree.publicNames.row(i);
        const path = concat("crate::tsonic_types::", row.target);
        if (name === concat("::std::boxed::Box<dyn ", concat(path, ">"))) return concat("::std::boxed::Box<dyn crate::types::", concat(row.name, ">"));
        if (name === path) return concat("crate::types::", row.name);
        if (name === concat("dyn ", path)) return concat("dyn crate::types::", row.name);
        if (name === concat("(dyn ", concat(path, " + 'static)"))) return concat("(dyn crate::types::", concat(row.name, " + 'static)"));
    }
    return name;
}

function sequenceAlias(out: mut<Writer>, tree: Tree, type: Type): boolean {
    const inner = type.inner;
    if (inner === null) return false;
    for (let i: uint32 = 0; i < tree.publicNames.count(); i += 1) {
        const row = tree.publicNames.row(i);
        const value = row.representation;
        if (value === null || value.name !== type.name) continue;
        const element = value.inner;
        if (element !== null && element.same(inner)) {
            out.text(concat("crate::types::", row.name));
            return true;
        }
    }
    return false;
}
