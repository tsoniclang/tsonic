import { design } from "../../../design.js";
import type { DispatchRequest } from "../../layout/requirements.js";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Alternatives } from "../../layout/view.js";
import { Dispatch } from "../../tree/tree.js";

/** [lld] Take the result carrier from this dispatch request. It is common to every supplier of this slot. For every original delivery reaching the requested view, retain its tag and select the implementation at this slot. */
export function delivery(
    program: Program,
    layout: mut<Layout>,
    choices: Alternatives,
    request: DispatchRequest,
    slot: uint32,
): Dispatch | null {
    design();
}
