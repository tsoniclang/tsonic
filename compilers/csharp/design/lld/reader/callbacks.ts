import { design } from "../design.js";
import { Type } from "./packages/signatures";

export function callback(type: Type): boolean {
    design();
}

import { Scope } from "./find";
import { Nulls } from "./packages/attributes";
import { Item } from "./links";

export function delegate(type: Type, flags: mut<Nulls>, item: mut<Item>, slot: uint32, scope: Scope): string {
    design();
}
