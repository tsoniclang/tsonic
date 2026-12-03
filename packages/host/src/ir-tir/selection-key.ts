import type { KeyData } from "../ids/contract.js";
import type { HirCallableEndpoint } from "../ir-hir/contract.js";
import { callableEndpointKey } from "../ir-hir/index.js";
import type { AccessLocation } from "../ir-infer/contract.js";
import { artifactBindingsData, bindingVectorData, memberStorageData } from "../ir-types/index.js";
import type { MemberSelectionKey, TirAccessorApplication } from "./contract.js";

const endpointKey = (endpoint: HirCallableEndpoint | null): KeyData => endpoint === null ? null : callableEndpointKey(endpoint);

const locationKey = (location: AccessLocation): KeyData => location.kind === "accessor" ? [location.kind]
  : location.kind === "static" ? [location.kind, location.field.owner, location.field.node, location.qualifier]
    : location.kind === "method" ? [location.kind, location.call.body, location.call.node]
    : [location.kind, location.check.kind === "none" ? [location.check.kind] : [location.check.kind, location.check.failure], location.receiver];

const accessorKey = (accessor: TirAccessorApplication | null): KeyData => {
  if (accessor === null) return null;
  const { signature, bindings, activation } = accessor;
  return [signature, bindingVectorData(bindings),
    activation === null ? null : [activation.body, artifactBindingsData(activation.bindings)]];
};

export const selectionKey: MemberSelectionKey = member => {
  const decision = member.decision;
  return [
    memberStorageData(decision), decision.read, decision.write,
    endpointKey(decision.getter), endpointKey(decision.setter),
    locationKey(decision.location), accessorKey(member.getter), accessorKey(member.setter),
  ];
};
