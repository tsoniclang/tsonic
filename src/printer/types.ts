import { decimal } from "../platform/format.js";
import type { mut } from "@platform/core";
import type { Tree } from "../tree/tree.js";
import type { Type } from "../tree/type.js";
import type { Writer } from "./writer.js";

export function printType(out: mut<Writer>, tree: Tree, type: Type): void {
    const inner = type.inner;
    const extent = type.extent;
    if (extent !== null && inner !== null) {
        out.text("[");
        printType(out, tree, tree.types.at(inner));
        out.text("; ");
        out.text(decimal(extent));
        out.text("]");
        return;
    }
    if (type.name === "slice" && inner !== null) {
        out.text("[");
        printType(out, tree, tree.types.at(inner));
        out.text("]");
        return;
    }
    out.text(type.name);
    if (inner === null) return;
    const generic = type.name !== "&" && type.name !== "&mut" && type.name !== "*const" && type.name !== "*mut";
    if (type.name === "tsonic_runtime::mutex::Guard") out.text("<'_, ");
    else out.text(generic ? "<" : " ");
    printType(out, tree, tree.types.at(inner));
    const second = type.second;
    if (second !== null) {
        out.text(", ");
        printType(out, tree, tree.types.at(second));
    }
    if (generic) out.text(">");
}
