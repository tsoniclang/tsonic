import { decimal } from "../platform/format.js";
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
    out.text(type.name === "borrowed-local" ? "tsonic_runtime::Borrowed" : type.name);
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
    out.text(") -> Result<");
    printType(out, tree, row.result);
    out.text(", tsonic_runtime::Failure>>;");
}
