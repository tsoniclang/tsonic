import { design } from "../../design.js";
import { type Body } from "../../core/bodies/body.js";
import type { InstanceId } from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import { type uint32 } from "../../platform/core.js";
import { type TypeId } from "../../types/rows/type-rows.js";
export interface Components {
    count(): uint32;
    type(position: uint32): TypeId;
    lent(position: uint32): boolean;
    target(position: uint32): InstanceId | null;
}
export function cloneBody(origin: Origin, type: TypeId, parts: Components, logical: TypeId | null): Body {
    design();
}
