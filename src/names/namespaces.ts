import { is } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import type { Heads } from "./heads.js";
import type { Links } from "./links.js";
import { NamespaceValue } from "./symbol.js";

// A module name is found among the names of the file. No local name can hide it in the place of a type.
export function namespaceNamed(syntax: Syntax, links: Links, heads: Heads, site: NodeId, space: string): NamespaceValue | null {
    const key = syntax.file(syntax.homeOf(site)).findName(space);
    const value = key === null ? null : links.value(heads, key, false);
    return is<NamespaceValue>(value) ? value : null;
}
