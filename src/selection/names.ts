import type { InstanceId, ExternalId } from "@core/storage/key";
import { concat, decimal } from "../platform/format.js";

export function functionName(id: InstanceId): string { return concat("f", decimal(id.position)); }

export function externalName(id: ExternalId): string { return concat("external_", decimal(id.position)); }
