import type { TypeId } from "@types/rows/type-rows";
import type { ClosureId, InstanceId, ExternalId } from "@core/storage/key";
import { concat, decimal } from "../platform/format.js";

export function functionName(id: InstanceId): string { return concat("f", decimal(id.position)); }

export function externalName(id: ExternalId): string { return concat("external_", decimal(id.position)); }

export function arrowName(id: TypeId): string { return concat("Function_", decimal(id.position)); }
export function arrowPath(id: TypeId): string { return concat("crate::tsonic_types::", arrowName(id)); }
export function closureName(id: ClosureId): string { return concat("closure_", decimal(id.position)); }
