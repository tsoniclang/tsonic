import { design } from "../../design.js";
import type { Literal } from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Preserve the closed type, source spelling where applicable, exact integer and floating bits and absence. For a literal absence emit the installation prefix directly without saving the inert payload. Finish Literal.install when a constant is materialized. A direct constant has no installation. */
export function writeLiteral(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Literal): uint32 {
    design();
}
