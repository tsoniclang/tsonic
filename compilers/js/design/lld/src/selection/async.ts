/** [lld] Check the native Promise convention against the selected delivery and disposal evidence. */
import { design } from "../../design.js";
import type { Program, SourceSite } from "@program/rows/program";
import type { Refusal } from "@program/targets/refusal";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Outcomes } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";

/** [lld] Check the actual JS layout for a task or callable then. A free function or renamed method need not expose then. */
export function thenable(program: Program, layout: Layout, type: TypeId): boolean {
    design();
}

/** [lld] Read SelectedBody.taskLoss once. Report JS_ASYNC01 at its site, with any mandatory field and related creation or declaration. Do not search disposal paths. */
export function checkAsync(program: Program, layout: Layout, body: SelectedBody): Refusal | null {
    design();
}

/** [lld] At the actual provider, async return, wait or async offer inspect Outcomes.delivered in that context. Only a delivered type with an assimilated JS shape produces JS_ASYNC02. */
export function checkDelivery(program: Program, layout: Layout, answer: Outcomes, site: SourceSite): Refusal | null {
    design();
}
