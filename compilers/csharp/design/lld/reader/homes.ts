import { design } from "../design.js";
import { Assembly } from "./packages/assemblies";
import { Item } from "./links";
import { Spellings } from "./packages/identity";

/** [lld] ownership is the evidence of an end, recorded for every type. Only Tsonic.Native.Owner turns the head into an owner. */
export function head(source: Assembly, path: string, names: Spellings, ownership: string): Item {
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
