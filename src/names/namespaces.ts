import { findUnits, sliceUnits, unitLength } from "../platform/strings.js";
import { is, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import type { Heads } from "./heads.js";
import type { Links } from "./links.js";
import { NamespaceValue } from "./symbol.js";

// `n.File` in the place of a type or after `new` is one name with a point in it.
export class PointedName implements ImplicitlyCopyable {
    readonly space: string;
    readonly name: string;

    constructor(space: string, name: string) {
        this.space = space;
        this.name = name;
    }
}

export function pointed(label: string): PointedName | null {
    const point: uint32 | null = findUnits(label, ".", 0);
    if (point === null) return null;
    const space = sliceUnits(label, 0, point);
    const name = sliceUnits(label, point + 1, unitLength(label));
    return space === null || name === null ? null : new PointedName(space, name);
}

// A module name is found among the names of the file. No local name can hide it in the place of a type.
export function namespaceNamed(syntax: Syntax, links: Links, heads: Heads, site: NodeId, space: string): NamespaceValue | null {
    const key = syntax.fileOf(site).findName(space);
    const value = key === null ? null : links.value(heads, key, false);
    return is<NamespaceValue>(value) ? value : null;
}
