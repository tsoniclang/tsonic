import { design } from "../../../design.js";
import type { Shapes } from "../../layout/size.js";
import type { Tree } from "../../tree/tree.js";

export function selectReady(shapes: Shapes, tree: mut<Tree>): void {
    design();
}
