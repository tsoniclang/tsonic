/** [lld]
 * Owns: The open and settled choices of an outermost loop, and which run comes next
 * Excludes: What a candidate does
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { RegionId } from "../../flow/regions.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";

class Influence implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Influence): boolean {
        design();
    }
    exceeds(other: Influence): boolean {
        design();
    }
}

export type { Influence };
export const influenceNone = new Influence("none");
export const influenceInside = new Influence("inside");
export const influenceWhole = new Influence("whole");

export class Reach implements ImplicitlyCopyable {
    readonly type: TypeId | null;
    readonly place: RegionId | null;
    readonly least: Influence;
    readonly most: Influence;

    constructor(type: TypeId | null, place: RegionId | null, least: Influence, most: Influence) {
        design();
    }

    varies(): boolean {
        design();
    }
}

export class Outcome {
    readonly inputs: List<Reach>;
    readonly returns: boolean;
    readonly stops: boolean;

    constructor(
        selected: DeclarationId,
        signature: TypeId | null,
        inputs: owned<List<Reach>>,
        returns: boolean,
        stops: boolean,
    ) {
        design();
    }

    selects(other: Outcome): boolean {
        design();
    }

    change(input: uint32, low: boolean): Influence {
        design();
    }

    ends(low: boolean): boolean {
        design();
    }

    varies(): boolean {
        design();
    }
}

export class Choices {
    constructor() {
        design();
    }

    enter(this: mut<Choices>, loop: NodeId): boolean {
        design();
    }

    leave(this: mut<Choices>): void {
        design();
    }

    active(): boolean {
        design();
    }
    bounded(): boolean {
        design();
    }

    restart(this: mut<Choices>): void {
        design();
    }

    note(this: mut<Choices>, node: NodeId, site: Span, outcome: owned<Outcome>): void {
        design();
    }

    find(node: NodeId): uint32 | null {
        design();
    }

    change(position: uint32, input: uint32): Influence {
        design();
    }
    ends(position: uint32): boolean {
        design();
    }

    advance(this: mut<Choices>, syntax: Syntax, rows: TypedRows, loop: NodeId, reports: mut<Reports>): boolean {
        design();
    }

    reset(this: mut<Choices>): void {
        design();
    }
}
