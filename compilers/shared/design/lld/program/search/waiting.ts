/** [lld]
 * Owns: the applications that the search meets and that have no made function yet
 * Must not: compute one
 * Suspend on the outstanding term and application. A wake resumes exactly the dependent work after
 * the answer has been supplied. Preserve ordering with other required header work.
 * Discard the speculative component projections of a search that
 * requests values. Layout can reuse only projections made with the
 * answers in hand. Preserve the existing wait for text inputs.
 * Reproject each deferred request at the concrete application using the
 * same substitution as its signature. Preserve the originating node,
 * requireTrue and the use's Applied chain. Do not discard a required check
 * because another site, an alias or an ordinary value query has an answer.
 * A selected extent learned while checking a header remains a demand
 * of its generic owner. Resume the selected call with closed arguments
 * before publishing an array shape.
 * Pass the concrete site and chain to diagnostics through Progress.applications.
 */

import { design } from "../../design.js";
import type { IdList } from "../../base/identity/list.js";
import type { Source } from "../applications/translation.js";
import type { Initializers } from "../templates/initializers.js";
import type { InstanceKey } from "../../core/storage/key.js";
import { Application } from "../../diagnostics/made.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type owned, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { Followed } from "../applications/demand.js";
import { Applied } from "../templates/requests.js";
import { Search, type SearchInputs } from "./search.js";

export class Waiting implements ImplicitlyCopyable {
    readonly place: NodeId;
    readonly text: boolean;
    readonly owner: DeclarationId;
    readonly application: Applied | null;

    readonly instance: uint32;

    constructor(place: NodeId, owner: DeclarationId, application: Applied | null, text: boolean, instance: uint32) {
        design();
    }

    key(): InstanceKey | null {
        design();
    }
}

class Found {
    rows: List<Waiting>;

    constructor() {
        design();
    }

    add(this: mut<Found>, row: Waiting): void {
        design();
    }

    direct(this: mut<Found>, owner: DeclarationId, rows: TypedRows): void {
        design();
    }
}

export function hasApplication(waiting: List<Waiting>): boolean {
    design();
}

export class Progress {
    followed: List<Followed>;
    pending: List<uint32>;
    texts: Found;
    seeded: boolean;
    instances: uint32;
    claimed: uint32;
    definitions: uint32;

    constructor(reader: owned<string>) {
        design();
    }

    takeTexts(this: mut<Progress>): List<Waiting> {
        design();
    }

    applications(bindings: Bindings, headers: Headers, application: Applied | null): List<Application> {
        design();
    }
}

export class Roots {
    readonly bindings: borrow<Bindings, bindings>;

    constructor(bindings: Bindings, constants: Initializers, ready: IdList<Declaration>, source: Source | null) {
        design();
    }

    seed(headers: mut<Headers>, search: mut<Search>, reports: mut<Reports>): void {
        design();
    }
}

/** [lld] Lend the counter to every Search.next call, including resumed rounds. */
export function waitingIn(
    roots: Roots,
    headers: mut<Headers>,
    inputs: mut<SearchInputs>,
    progress: mut<Progress>,
    reports: mut<Reports>,
): List<Waiting> {
    design();
}
