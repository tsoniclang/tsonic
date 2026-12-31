import { design } from "../design.js";
import { Scope } from "./find";
import { Assembly } from "./packages/assemblies";
import { Item, SourceBinding } from "./links";
import { Omission } from "./reasons";

export class Group {
    items: Item[];
    bindings: SourceBinding[];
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

    /** [lld] Use the ordinary named type projection for Object parameters. Generate distinct input forms only for real choices of arity or representation. */
    read(this: mut<Group>, scope: Scope, owner: string, method: uint32, project: boolean): void {
        design();
    }
}
