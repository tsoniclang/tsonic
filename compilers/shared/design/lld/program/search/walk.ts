/** [lld]
 * Follow the paired evaluation body of an external reference as an ordinary helper, including its header dependencies.
 * Follow the normalized conditions of each formal to its interface claims.
 * Include all possible suppliers of a conjunction or alternative before
 * executing a request. Signature and body dependencies use the ordinary
 * checked implementation of each concrete claim.
 * Traverse a concrete conversion by its claim. For an abstract conversion the
 * enclosing application supplies dependencies through its bound arguments.
 * Responsibility: The code that checked rows can run, and that a release of their values can run
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedBody, TypedRows } from "../../typing/rows/body.js";
import { Named, NeedMember, type Step } from "../templates/dependencies.js";
import type { Initializers } from "../templates/initializers.js";
import type { Waiting } from "./waiting.js";

export function unread(bindings: Bindings, id: DeclarationId, site: NodeId | null, reports: mut<Reports>): boolean {
    design();
}

export function headersOf(bindings: Bindings, tasks: HeaderTasks, step: Named, work: mut<List<Step>>): void {
    design();
}

export function followMember(
    bindings: Bindings,
    tasks: mut<HeaderTasks>,
    step: NeedMember,
    work: mut<List<Step>>,
    reports: mut<Reports>,
): boolean {
    design();
}

export class Walk {
    constructor(bindings: Bindings, headers: mut<Headers>, inputs: Initializers) {
        design();
    }

    follow(this: mut<Walk>, body: TypedBody, work: mut<List<Step>>, reports: mut<Reports>): boolean {
        design();
    }

    text(this: mut<Walk>, outer: TypedRows, waiting: Waiting, work: mut<List<Step>>, reports: mut<Reports>): boolean {
        design();
    }

    parts(this: mut<Walk>, step: Named, work: mut<List<Step>>, reports: mut<Reports>): boolean {
        design();
    }
}
