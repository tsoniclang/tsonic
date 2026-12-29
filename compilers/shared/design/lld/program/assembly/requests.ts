/** [lld]
 * Owns: Each statement of `attr` with its declaration, member or parameter, once
 * Excludes: What a statement means
 */

import { design } from "../../design.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { AttributeSubject } from "../rows/attributes.js";

export class Request implements ImplicitlyCopyable {
    readonly subject: AttributeSubject;
    readonly node: NodeId;
    constructor(subject: AttributeSubject, node: NodeId) {
        design();
    }
}

export class Requests {
    early: List<Request>;
    late: List<Request>;

    constructor() {
        design();
    }
}

export function bindRequests(bindings: mut<Bindings>, headers: Headers, reports: mut<Reports>): boolean {
    design();
}

export function requestsOf(bindings: Bindings, reports: mut<Reports>): Requests | null {
    design();
}
