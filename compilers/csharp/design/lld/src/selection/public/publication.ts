import { design } from "../../../design.js";
import type { Shapes } from "../../layout/size.js";
import { type List } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import { Refusal } from "@program/targets/refusal";
import { Publication } from "../../tree/publication.js";

export function publications(shapes: Shapes, entries: List<Entry>, space: string): Publication[] | Refusal {
    design();
}
