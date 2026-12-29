import { design } from "../../../design.js";
import type { Shapes } from "../../layout/size.js";
import { type List } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import { Refusal } from "@program/targets/refusal";
import { Publication } from "../../tree/publication.js";

/** [lld] Publish the selected signatures. The inline task exception requires a selected Task with canSuspend false. */
export function publications(shapes: Shapes, entries: List<Entry>, space: string): Publication[] | Refusal {
    design();
}
