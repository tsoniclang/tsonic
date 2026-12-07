import type { HirBody, HirNode, HirRule, HirSite } from "./contract.js";
import type { BodyId, DefId, SourceNodeRef } from "../ids/contract.js";
import type { HirDataWork, HirFieldVisit } from "./walk.js";
import { walkHirFields } from "./walk.js";

export interface HirNodeEntry {
  readonly node: HirNode;
  readonly ordinal: number;
  readonly parent: HirNodeEntry | null;
  readonly body: HirBody | null;
  readonly sourceBody: HirBody | null;
  readonly item: DefId;
  readonly source: SourceNodeRef;
  readonly required: [number, number, number];
  end: number;
}

export interface HirInventory {
  readonly nodes: readonly HirNode[];
  readonly entries: readonly HirNodeEntry[];
  readonly nodesById: ReadonlyMap<number, HirNode>;
  readonly entriesById: ReadonlyMap<number, HirNodeEntry>;
  readonly receivers: readonly { readonly access: HirNodeEntry; readonly expression: HirNodeEntry }[];
  readonly starts: ReadonlyMap<HirNode, number>;
  readonly ends: ReadonlyMap<HirNode, number>;
  readonly parents: ReadonlyMap<HirNode, HirNode | null>;
  readonly owners: ReadonlyMap<HirNode, HirBody>;
  readonly itemOwners: ReadonlyMap<HirNode, DefId>;
  readonly bodies: ReadonlyMap<BodyId, HirBody>;
  readonly bodyParents: ReadonlyMap<HirBody, HirBody | null>;
  readonly repeated: readonly HirNodeEntry[];
}

export type HirReport = (rule: HirRule, site: HirSite, reason: string) => void;

export interface HirDataRoot {
  readonly work: HirDataWork;
  readonly site: HirSite;
  readonly node: HirNode | null;
  readonly body: HirBody | null;
}

export interface HirDataVisit extends HirDataRoot, HirFieldVisit {}

export function walkHirData(root: HirDataRoot, visit: (data: HirDataVisit) => void): void {
  walkHirFields(root.work, data => { visit({ ...root, ...data }); });
}
