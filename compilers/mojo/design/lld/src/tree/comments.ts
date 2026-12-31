import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import type { borrow, mut } from "@platform/core";
import type { List } from "@platform/list";

/** [lld] Sparse ordered lines keyed by a native row and side. A missing entry shares the empty list. */
export class Comments<Row> {
    constructor() {
        design();
    }
    add(this: mut<Comments<Row>>, owner: Id<Row>, trailing: boolean, line: string): void {
        design();
    }
    at(owner: Id<Row>, trailing: boolean): borrow<List<string>, this> {
        design();
    }
    has(owner: Id<Row>): boolean {
        design();
    }
}
