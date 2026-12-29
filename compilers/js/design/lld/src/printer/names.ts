import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import { type mut, type uint32 } from "@platform/core";
import { type Binding } from "../tree/binding.js";
import type { Rows } from "../tree/rows.js";

export class Names {
    constructor(bindings: uint32) {
        design();
    }

    enter(): uint32 {
        design();
    }

    leave(this: mut<Names>, mark: uint32): void {
        design();
    }

    give(this: mut<Names>, id: Id<Binding>, bindings: Rows<Binding>): void {
        design();
    }

    of(id: Id<Binding>): string {
        design();
    }
}
