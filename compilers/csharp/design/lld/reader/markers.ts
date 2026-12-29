import { design } from "../design.js";
import { Assembly } from "./packages/assemblies";
import { Item } from "./links";

export class Marker {
    readonly id: string;
    readonly assembly: string;
    readonly owner: string;
    readonly constructorRow: uint32;
    readonly sites: uint32;
    readonly repeatable: boolean;
    parameters: string[];
    named: string[];
    types: string[];

    constructor(source: Assembly, owner: string, row: uint32, selected: uint32) {
        design();
    }

    describe(name: string): Item {
        design();
    }
}

export function constructors(source: Assembly, path: string): Marker[] {
    design();
}
