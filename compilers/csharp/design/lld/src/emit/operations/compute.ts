import { design } from "../../../design.js";
import type { PlaceId } from "@core/storage/place";
import type { Shapes } from "../../layout/size.js";
import type { Body } from "@core/bodies/body";
import type { Operation } from "@core/operations/operation";
import { Assign } from "../../tree/statement.js";

export function compute(
    shapes: Shapes,
    rows: Body,
    row: Operation,
    copies: Map<uint32, PlaceId> | null,
): Assign | null {
    design();
}
