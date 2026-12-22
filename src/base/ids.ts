import type { uint32 } from "../platform/core.js";
import type { Id } from "./id.js";

// Domains name independent sequences whose rows live in different stages.
export class CaptureDomain {}
export class WitnessDomain {}
export class InstanceDomain {}
export class EntryDomain {}
export class ContextDomain {}

export type CaptureId = Id<CaptureDomain>;
export type WitnessId = Id<WitnessDomain>;
export type InstanceId = Id<InstanceDomain>;
export type EntryId = Id<EntryDomain>;
export type ContextId = Id<ContextDomain>;

export function instanceKey(id: InstanceId | null): uint32 {
    return id === null ? 0 : id.position + 1;
}
