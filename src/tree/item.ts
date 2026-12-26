import type { ImplicitlyCopyable } from "@platform/core";
import type { Routine } from "./routine.js";

export class Module implements ImplicitlyCopyable {
    readonly name: string;
    readonly path: string;

    constructor(name: string, path: string) {
        this.name = name;
        this.path = path;
    }
}

export class Start implements ImplicitlyCopyable {
    readonly fails: boolean;
    readonly module: string;
    readonly name: string;

    constructor(module: string, name: string, fails: boolean) {
        this.fails = fails;
        this.module = module;
        this.name = name;
    }
}

export class Export implements ImplicitlyCopyable {
    readonly module: string;
    readonly name: string;
    readonly alias: string;

    constructor(module: string, name: string, alias: string) {
        this.module = module;
        this.name = name;
        this.alias = alias;
    }
}

export type Item = Module | Routine | Start | Export;
