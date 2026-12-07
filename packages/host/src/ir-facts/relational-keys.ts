import type { KeyData, LibraryExportIdentity, SourceNodeRef } from "../ids/contract.js";
import { memberStorageData } from "../ir-types/index.js";
import { memberSelectionKey } from "../ir-tir/index.js";
import type { EscapeTarget, FieldProjectionIdentityData, RelationalSite } from "./contract.js";

export const fieldProjectionIdentityData: FieldProjectionIdentityData = member => {
  const { decision } = member;
  const { location } = decision;
  return location.kind === "data" && location.receiver === "by-reference" && location.check.kind === "none"
    && member.getter === null && member.setter === null && decision.getter === null && decision.setter === null
    ? ["storage", memberStorageData(decision)]
    : ["selection", memberSelectionKey(member)];
};

type RelationalSiteData = readonly (string | number | null)[];

const nodeSiteData = (node: SourceNodeRef): RelationalSiteData => node.kind === "body"
  ? ["node", "body", node.value.body, node.value.node] : ["node", "item", node.value.owner, node.value.node];

const declaredSiteData = (identity: LibraryExportIdentity, ordinal: number): RelationalSiteData => [
  "declared", identity.module.providerId, identity.module.providerVersion, identity.module.packageName,
  identity.module.moduleSpecifier, identity.module.providerModuleId, identity.exportId, identity.memberId, identity.signatureId, ordinal,
];

const relationalSiteData = (site: RelationalSite): RelationalSiteData => site.kind === "node"
  ? nodeSiteData(site.node) : declaredSiteData(site.identity, site.site);

export const escapeData = (target: EscapeTarget): KeyData => {
  switch (target.kind) {
    case "return": case "throw": return [target.kind];
    case "receiver": return [target.kind, target.path];
    case "parameter": case "capture": return [target.kind, target.index, target.path];
    case "shared": return [target.kind, target.definition, target.path];
    case "callback": case "suspension": return [target.kind, relationalSiteData(target.at)];
    case "external": return [target.kind, target.boundary];
  }
};
