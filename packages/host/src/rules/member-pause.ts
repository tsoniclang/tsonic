import type { DefId, NodeRef, Origin, TyId } from "../ids/contract.js";
import type { InferredPartType, IteratorMemberInput } from "../ir-infer/contract.js";
import type { BindingVector, MemberInventory } from "../ir-types/contract.js";
import type { AccessorArmRequest, AppliedAccessorArm, BoundMemberStorage, BoundMethodCallee, ContributionKey, MemberAccessRole, MemberRuleCompletion, MemberRuleStep, PropertyChainRole } from "../ir-infer/contract.js";
import type { MemberInventoryEntry, MemberInventoryRequest, MemberKey, MemberOrigin, MemberTypeRequest, TypeEvidence } from "../ir-types/contract.js";
import { callerDefect } from "./frontier.js";

export interface MemberOwner {
  readonly kind: "member-rules";
}

export type MemberDestination = { readonly kind: "member" } | { readonly kind: "iterator-read"; readonly input: IteratorMemberInput;
  readonly inventory: MemberInventory } | { readonly kind: "contribution";
  readonly occurrence: NodeRef; readonly key: ContributionKey; readonly result: TyId; readonly checkedRead: TyId | null;
  readonly chain: PropertyChainRole; readonly inferredField?: InferredPartType };

export interface ReachedAccessorGetter {
  readonly arm: AppliedAccessorArm;
  readonly read: TyId;
}

export interface MemberAccessOrigins {
  readonly key: MemberKey;
  readonly origins: readonly MemberOrigin[];
  readonly readOrigins: readonly MemberOrigin[];
  readonly writeOrigins: readonly MemberOrigin[];
}

interface MappedSlot {
  readonly mapped: Extract<MemberOrigin, { readonly kind: "mapped" }>;
  readonly bindings: BindingVector;
}

export type MemberPhase =
  | { readonly kind: "inventory"; readonly receiver: TyId; readonly key: MemberKey; readonly selection: DefId | MappedSlot;
      readonly access: Exclude<MemberAccessRole, "call">;
      readonly storage: BoundMemberStorage | null; readonly receiverEvidence: TypeEvidence }
  | { readonly kind: "type"; readonly request: MemberTypeRequest; readonly inventory: MemberInventoryEntry;
      readonly storage: BoundMemberStorage | MappedSlot | null }
  | { readonly kind: "method-inventory"; readonly request: MemberInventoryRequest; readonly key: MemberKey; readonly method: BoundMethodCallee }
  | { readonly kind: "method-type"; readonly request: MemberTypeRequest; readonly inventory: MemberInventoryEntry;
      readonly method: BoundMethodCallee }
  | { readonly kind: "accessor"; readonly request: AccessorArmRequest; readonly member: MemberAccessOrigins;
      readonly getter: ReachedAccessorGetter | null }
  | { readonly kind: "checked-type"; readonly request: MemberTypeRequest };

export type MemberStep = MemberRuleStep<MemberRuleCompletion, MemberSuspension>;

const authority: { readonly owner: "rules" } = { owner: "rules" };

interface PendingMember {
  readonly owner: MemberOwner;
  readonly phase: MemberPhase;
  readonly destination: MemberDestination;
  readonly origin: Origin;
  consumed: boolean;
}

export class MemberSuspension {
  readonly #state: PendingMember;

  private constructor(key: typeof authority, state: PendingMember) {
    if (key !== authority) callerDefect("a member resume requires its actual Rules suspension", null);
    this.#state = state;
  }

  static pause(owner: MemberOwner, phase: MemberPhase, destination: MemberDestination, origin: Origin): MemberStep {
    return { kind: "paused", earned: [], requests: [phase.kind === "inventory" || phase.kind === "method-inventory"
      ? { kind: "membersOf", request: phase.kind === "inventory" ? phase.receiver : phase.request }
      : phase.kind === "accessor" ? { kind: "accessorArm", request: phase.request } : { kind: "memberTypeOf", request: phase.request }],
    paused: new MemberSuspension(authority, { owner, phase, destination, origin, consumed: false }) };
  }

  static consume(owner: MemberOwner, paused: MemberSuspension): PendingMember {
    if (typeof paused !== "object" || paused === null || !(#state in paused))
      return callerDefect("a member resume requires its actual Rules suspension", null);
    const state = paused.#state;
    if (state.owner !== owner || state.consumed)
      return callerDefect("resume the active member Rules phase once in its actual rule table", state.origin);
    state.consumed = true;
    return state;
  }
}
