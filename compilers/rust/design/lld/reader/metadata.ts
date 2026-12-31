/** [lld]
 * Owns: Cargo packages, their target graph and the inputs that selected it.
 * Identify a package by canonical manifest. Resolve normal edges by alias. Keep
 * only the features selected by Cargo tree for this target and application.
 * Do not descend through a host macro when selecting normal features.
 * Excludes: Producing documentation and storing inspection answers.
 */

import { design } from "../design.js";
import { Json } from "./json";

/** The fields needed to check the runtime and edition of a project. */
export function manifest(folder: string): string[] {
    design();
}

/** Package name, library path and binary paths relative to the manifest. */
export function roots(folder: string): string[] {
    design();
}

/** The selected target from the environment or the compiler host. */
export function targetTriple(folder: string): string {
    design();
}

/** Read a compiler report with the same executable selection as the build. */
export function toolVersion(folder: string, name: string): string {
    design();
}

/** Run with Cargo offline. Only fixed queries may reuse a successful answer. */
export function invoke(
    folder: string,
    program: string,
    args: string[],
    variables: string[],
    remember: boolean,
): string {
    design();
}

/** Return a variable or the supplied default for a missing name. */
export function setting(name: string, fallback: string): string {
    design();
}

/** The directory containing Cargo settings and the registry. */
export function cargoHome(): string {
    design();
}

/** One validated Cargo answer. Integer references index its JSON table. */
export class Graph {
    readonly root: string;
    readonly triple: string;
    readonly json: Json;
    constructor(root: string, triple: string) {
        design();
    }

    /** Refuse changes to manifests, the lock or settings since discovery. */
    unchanged(): void {
        design();
    }
    /** Settings contributing to the inspection question. */
    settings(): string[] {
        design();
    }
    /** Return zero for a package outside this graph. */
    local(folder: string): uint32 {
        design();
    }
    /** Return zero for an unknown package id. */
    packageRow(id: string): uint32 {
        design();
    }
    /** Normal direct edges of the given package. */
    direct(pkg: uint32): uint32[] {
        design();
    }
    /** Resolve the package itself or a unique direct edge of the producer. */
    selected(folder: string, alias: string): uint32 {
        design();
    }
    /** The package's library target. */
    library(pkg: uint32): uint32 {
        design();
    }
    /** The package features in the selected build. */
    features(pkg: uint32): string[] {
        design();
    }
    /** The folder for paths in the package's dependency files. */
    base(pkg: uint32): string {
        design();
    }
    /** Deterministic identity of the non-development subgraph. */
    reached(pkg: uint32): string {
        design();
    }
    /** The unique direct alias of the native source package, or crate for this project. */
    dependency(folder: string): string {
        design();
    }
}

/** Graphs are owned by a reader and shared by command and document queries through indices. */
export class Graphs {
    values: Graph[];
    constructor() {
        design();
    }
    /** Reuse only a still valid graph for this canonical root and target. */
    index(this: mut<Graphs>, folder: string): uint32 {
        design();
    }
}
