import type { KeyData } from "../ids/contract.js";
import type { HirCallableEndpoint } from "../ir-hir/contract.js";
import { callableEndpointKey } from "../ir-hir/index.js";
import type { AccessLocation } from "../ir-infer/contract.js";
import { bindingVectorData, memberStorageData } from "../ir-types/index.js";
import type { MemberSelectionKey, TirAccessorApplication } from "./contract.js";

const endpointKey = (endpoint: HirCallableEndpoint | null): KeyData => endpoint === null ? null : callableEndpointKey(endpoint);

const locationKey = (location: AccessLocation): KeyData => location.kind === "structural-property" ? [location.kind]
  : location.kind === "accessor" ? location.receiver === "static"
  ? [location.kind, location.receiver, location.qualifier.node, location.qualifier.sequenceTerminal] : [location.kind, location.receiver]
  : location.kind === "static" ? [location.kind, location.field.owner, location.field.node, location.qualifier]
    : location.kind === "method" ? [location.kind, location.call.body, location.call.node]
    : [location.kind, location.check.kind === "none" ? [location.check.kind] : [location.check.kind, location.check.failure], location.receiver];

const accessorKey = (accessor: TirAccessorApplication | null): KeyData => {
  if (accessor === null) return null;
  return [accessor.signature, bindingVectorData(accessor.bindings)];
};

export const selectionKey: MemberSelectionKey = member => {
  const decision = member.decision;
  return [
    memberStorageData(decision), decision.read, decision.write,
    endpointKey(decision.getter), endpointKey(decision.setter),
    locationKey(decision.location), accessorKey(member.getter), accessorKey(member.setter),
  ];
};
