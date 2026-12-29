/** [lld]
 * Owns: External operations and what implements them.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import { design } from "../../design.js";
import { Run } from "../tree/run.js";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import type { TypeId } from "@types/rows/type-rows";
import { IdList } from "@base/identity/list";
import type { ExternalKey } from "@core/storage/key";
import type { Origin } from "@core/storage/origin";
import { Refusal } from "@program/targets/refusal";
import { type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { type List } from "@platform/list";

export function constantAccess(form: string): boolean {
    design();
}

export function validPath(text: string): boolean {
    design();
}

export function errorMode(mode: string): boolean {
    design();
}

export class Providers {
    externals: IdList<ExternalKey>;
    origins: List<Origin>;

    constructor(selection: Selection) {
        design();
    }

    classProblem(program: Program, selection: Selection, type: TypeId, reason: string): Refusal {
        design();
    }
}

export class Effects implements ImplicitlyCopyable {
    readonly error: string;
    readonly completion: string | null;
    readonly close: string | null;
    constructor(error: string, completion: string | null, close: string | null) {
        design();
    }
}

export class Link implements ImplicitlyCopyable {
    readonly path: string;
    readonly count: uint32;
    readonly error: string;
    readonly completion: string | null;
    readonly close: string | null;
    readonly waits: boolean;
    readonly start: uint32;
    readonly safety: string;

    unsafe(): boolean {
        design();
    }

    constructor(path: string, conversions: Run<string>, effects: Effects, safety: string) {
        design();
    }
}

export class Links {
    ids: List<string>;

    constructor() {
        design();
    }

    begin(this: mut<Links>, id: string, path: string): void {
        design();
    }

    bind(this: mut<Links>, id: string, site: uint32, path: string): void {
        design();
    }

    value(this: mut<Links>, conversion: string): void {
        design();
    }

    callback(this: mut<Links>, input: uint32, bound: string): void {
        design();
    }

    finish(this: mut<Links>, error: string, completion: string | null, close: string | null, safety: string): void {
        design();
    }

    conversion(link: Link, index: uint32): string {
        design();
    }

    at(position: uint32, site: uint32): Link | null {
        design();
    }

    find(id: string): Link | null {
        design();
    }
}

export function pendingKernel(program: Program, selection: Selection): Refusal | null {
    design();
}

export function resolveLinks(program: Program, providers: Providers, links: Links): List<Link | null> | Refusal {
    design();
}

export function iteratorSites(rows: List<Link | null>, links: Links, providers: Providers): List<uint32> {
    design();
}
