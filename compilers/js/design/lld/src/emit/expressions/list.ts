import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import type { mut } from "@platform/core";
import { type Expression } from "../../tree/expression.js";
import { type ExpressionId } from "../frame/expression.js";
import type { FaultSite, Frame } from "../frame/frame.js";

export function remove(
    frame: mut<Frame>,
    site: FaultSite,
    packed: boolean,
    inputs: IdList<Expression>,
    used: boolean,
): ExpressionId {
    design();
}
