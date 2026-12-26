import type { mut } from "@platform/core";
import type { Tree } from "../tree/tree.js";
import type { Type } from "../tree/type.js";
import type { Writer } from "./writer.js";

export function printType(out: mut<Writer>, tree: Tree, type: Type): void {
    out.text(type.name);
    const inner = type.inner;
    if (inner === null) return;
    const generic = type.name === "Vec";
    out.text(generic ? "<" : " ");
    printType(out, tree, tree.types.at(inner));
    if (generic) out.text(">");
}
