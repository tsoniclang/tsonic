import { design } from "../design.js";
import { Assembly } from "./packages/assemblies";
import { Item } from "./links";
import { Spellings } from "./packages/identity";

export function head(source: Assembly, path: string, names: Spellings): Item {
    design();
}

export function arrayHead(): Item {
    design();
}

export function arrayMember(name: string, text: string): Item {
    design();
}

export function enumConstructor(source: Assembly, path: string, field: uint32): Item {
    design();
}
