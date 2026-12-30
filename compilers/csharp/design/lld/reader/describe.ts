import { design } from "../design.js";
import { Marker } from "./markers";
import { Assemblies, Stamp } from "./packages/assemblies";
import { Inputs } from "./packages/record";
import { Item, SourceBinding } from "./links";
import { Omission } from "./reasons";
import { Scope } from "./find";

export class Library {
    readonly module: string;
    content: string;
    items: Item[];
    bindings: SourceBinding[];
    omissions: Omission[];
    references: Item[];
    error: string;
    constructor(module: string) {
        design();
    }

    array(this: mut<Library>): void {
        design();
    }

    /** [lld] ownership is the evidence of an end of the type at path. */
    include(this: mut<Library>, scope: Scope, path: string, names: string[], owner: string, ownership: string): void {
        design();
    }

    close(this: mut<Library>, set: Assemblies): void {
        design();
    }
}

export class Reader {
    assemblies: Assemblies;
    constructor(bytes: uint32, work: uint32) {
        design();
    }
    marker(space: string, name: string): Marker[] {
        design();
    }
    open(this: mut<Reader>, inputs: Inputs): Map<string, Stamp> {
        design();
    }

    dependencies(this: mut<Reader>, modules: mut<Library[]>, members: string[]): void {
        design();
    }

    read(this: mut<Reader>, space: string, types: string[], members: string[]): Library {
        design();
    }
}
