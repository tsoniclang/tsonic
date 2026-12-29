import { design } from "../../../design.js";
import type { Shapes } from "../../layout/size.js";
import type { Type } from "../../tree/type.js";
import type { Body } from "@core/bodies/body";
import { type PlaceId } from "@core/storage/place";
import { Member, Reference } from "../../tree/expression.js";

export function placeValue(shapes: Shapes, rows: Body, id: PlaceId): Reference | null {
    design();
}

export function projection(type: Type): Member {
    design();
}
