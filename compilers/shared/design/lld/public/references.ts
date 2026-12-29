/** [lld]
 * Owns: Resolve occurrences by declaration identity in the retained binding
 * Excludes: Name resolution and lookup by spelling
 */
import { design } from "../design.js";
import type { InspectionView } from "./inspect.js";
import type { uint32 } from "../platform/core.js";
import type { List } from "../platform/list.js";

export class NameRow {
    readonly node: uint32;
    readonly spelling: string;
    readonly role: string;
    readonly space: string;
    readonly declaration: uint32 | null;

    constructor(node: uint32, spelling: string, role: string, space: string, declaration: uint32 | null) {
        design();
    }
}

export class DeclarationRow {
    readonly node: uint32;
    readonly name: uint32;
    readonly parent: uint32 | null;
    type: uint32 | null;
    signature: uint32 | null;
    receiver: string | null;
    restricted: boolean;
    rest: uint32 | null;
    inputs: List<uint32>;
    parameters: List<uint32>;

    constructor(node: uint32, name: uint32, parent: uint32 | null) {
        design();
    }
}

export function inspectionNames(view: InspectionView): List<NameRow> | null {
    design();
}

export function inspectionDeclarations(view: InspectionView): List<DeclarationRow> | null {
    design();
}
