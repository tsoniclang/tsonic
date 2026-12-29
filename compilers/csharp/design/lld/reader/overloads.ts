import { design } from "../design.js";
import { Scope } from "./find";
import { Assembly } from "./packages/assemblies";
import { Item, SourceBinding } from "./links";
import { Omission } from "./reasons";

export class Group {
    items: Item[];
    bindings: SourceBinding[];
    ambiguous: Set<string>;
    omissions: Omission[];
    constructor() {
        design();
    }

    add(this: mut<Group>, item: owned<Item>): void {
        design();
    }

    defaultConstructor(this: mut<Group>, source: Assembly, path: string): void {
        design();
    }

    select(this: mut<Group>): void {
        design();
    }

    read(this: mut<Group>, scope: Scope, owner: string, method: uint32, project: boolean): void {
        design();
    }
}
