/** [lld]
 * Owns: External operations and what implements them.
 * Establish a uniform bridge only for generic class members whose owner and parameters cross unchanged. Check the complete path, argument and result conversions, error and safety against every proposed link. Retain closed bridges for specializations, constraints and asynchronous adapters.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import type { ExternalForms } from "@program/targets/definitions";
import type { Bounds } from "./arguments.js";
import { design } from "../../design.js";
import { Run } from "../tree/run.js";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId } from "@types/rows/type-rows";
import { IdList } from "@base/identity/list";
import type { ExternalKey } from "@core/storage/key";
import type { Origin } from "@core/storage/origin";
import { Refusal } from "@program/targets/refusal";
import { type borrow, type owned, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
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
    constructor(error: owned<string>, completion: owned<string | null>, close: owned<string | null>) {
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

    constructor(path: owned<string>, conversions: Run<string>, effects: Effects, safety: owned<string>) {
        design();
    }
}

export class Links {
    ids: List<string>;

    constructor() {
        design();
    }

    begin(this: mut<Links>, id: string, path: owned<string>): void {
        design();
    }

    bind(this: mut<Links>, id: string, site: uint32, path: owned<string>): void {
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

    conversion(link: Link, index: uint32): borrow<string, this> {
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

/** [lld] Supply the uniform native applications to the shared definition planner. */
export function uniformLinks(
    program: Program,
    providers: Providers,
    links: Links,
    selected: List<Link | null>,
    bounds: Bounds,
): ExternalForms {
    design();
}
