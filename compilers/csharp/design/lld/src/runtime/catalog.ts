import { design } from "../../design.js";
import type { MachineMethod } from "../tree/operator.js";
import type { Transport } from "../tree/binding.js";
import type { Struct } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";

export class Runtime {
    blocks: boolean;
    interiors: boolean;
    words: boolean;
    scalarUnits: boolean;
    pointerIdentity: boolean;
    managed: boolean;
    place: boolean;
    foreign: boolean;
    managedArrays: boolean;
    arrays: boolean;
    textArrays: boolean;
    imports: boolean;
    workers: boolean;
    bounded: boolean;
    boundary: boolean;
    tasks: boolean;
    publications: boolean;
    sequences: boolean;
    pending: boolean;
    records: boolean;
    policies: boolean;
    bindings: boolean;
    message: boolean;
    text: boolean;
    format: boolean;
    literals: Map<uint32, string>;
    collections: boolean;
    numbers: boolean;
    faults: boolean;
    objects: boolean;
    addresses: boolean;
    small: boolean;

    constructor() {
        design();
    }

    published(this: mut<Runtime>, value: Transport): void {
        design();
    }

    include(this: mut<Runtime>, tree: Tree, types: Struct[]): void {
        design();
    }
}

export function requireMachine(used: mut<Runtime>, method: MachineMethod): void {
    design();
}
