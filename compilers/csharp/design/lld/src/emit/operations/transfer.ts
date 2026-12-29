import { design } from "../../../design.js";
import type { PlaceId } from "@core/storage/place";
import type { Shapes } from "../../layout/size.js";
import type { Verified } from "@core/bodies/verified";
import type { Operation, OperationId } from "@core/operations/operation";
import { Assign } from "../../tree/statement.js";

export function transfer(
    shapes: Shapes,
    code: Verified,
    id: OperationId,
    row: Operation,
    copies: Map<uint32, PlaceId> | null,
): Assign | null {
    design();
}
