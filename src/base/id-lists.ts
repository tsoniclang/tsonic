import type { IdList } from "./id-list.js";
import type { DeclarationDomain, NodeDomain } from "./ids.js";

export type NodeList = IdList<NodeDomain>;
export type DeclarationList = IdList<DeclarationDomain>;
