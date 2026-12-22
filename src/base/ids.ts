import type { uint32 } from "../platform/core.js";
import type { Id } from "./id.js";

// Domains name independent sequences whose rows live in different stages.
export class CaptureDomain {}
export class WitnessDomain {}
export class InstanceDomain {}
export class NodeDomain {}
export class NameDomain {}
export class DeclarationDomain {}
export class ScopeDomain {}
export class TypeDomain {}
export class EntryDomain {}
export class ContextDomain {}

export type CaptureId = Id<CaptureDomain>;
export type WitnessId = Id<WitnessDomain>;
export type InstanceId = Id<InstanceDomain>;
export type NodeId = Id<NodeDomain>;
export type NameId = Id<NameDomain>;
export type DeclarationId = Id<DeclarationDomain>;
export type ScopeId = Id<ScopeDomain>;
export type TypeId = Id<TypeDomain>;
export type EntryId = Id<EntryDomain>;
export type ContextId = Id<ContextDomain>;

export function instanceKey(id: InstanceId | null): uint32 {
    return id === null ? 0 : id.position + 1;
}

export function sameDeclarationId(left: DeclarationId | null, right: DeclarationId): boolean {
    return left !== null && left.same(right);
}

export function sameTypeId(left: TypeId | null, right: TypeId | null): boolean {
    return left === null ? right === null : right !== null && left.same(right);
}
