import { design } from "../design.js";
import { Spellings } from "./packages/identity";
import { Assemblies, Assembly } from "./packages/assemblies";

export function locate(set: Assemblies, name: string): uint32 | null {
    design();
}

export function follow(set: Assemblies, start: uint32, name: string): uint32 | null {
    design();
}

export class Scope {
    readonly source: borrow<Assembly, source>;
    readonly names: borrow<Spellings, names>;
    constructor(source: Assembly, names: Spellings) {
        design();
    }
}
