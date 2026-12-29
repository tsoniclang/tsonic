import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import type { Statement } from "../tree/statement.js";

export class Kept implements ImplicitlyCopyable {
    readonly text: string;
    readonly rows: uint32;
    readonly count: uint32;
    readonly rest: Id<Statement>;

    constructor(text: string, rows: uint32, count: uint32, rest: Id<Statement>) {
        design();
    }
}

export class Repeats {
    constructor() {
        design();
    }

    text(this: mut<Repeats>, id: Id<Statement>, depth: uint32): Kept | null {
        design();
    }

    again(this: mut<Repeats>, id: Id<Statement>, depth: uint32): boolean {
        design();
    }

    keep(this: mut<Repeats>, id: Id<Statement>, text: Kept): void {
        design();
    }
}
