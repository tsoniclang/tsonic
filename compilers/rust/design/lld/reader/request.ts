/** [lld]
 * Owns: The question, variant and input trace for one Rustdoc inspection.
 * Select standard documentation only for a matching toolchain. Validate registry
 * identity against the lock, track dependency files and build script outputs and
 * recheck the graph around inspection. Release work directories on every exit.
 * Excludes: Computing digests, selecting the store and interpreting Rust items.
 */

import { design } from "../design.js";
import { Graphs } from "./metadata";
import { Json } from "./json";

/** One inspected input, its path or contents and the base folder or locked checksum. */
export type Trace = { kind: string; value: string; base: string };

/** The selection remains fixed through input discovery and documentation. */
export class Request {
    readonly root: string;
    question: string;
    packageName: string;
    version: string;
    variant: string;
    identity: string;
    name: string;
    folder: string;
    base: string;
    lock: string;
    settings: string[];
    used: string[];
    constructor(folder: string, alias: string, producer: string, modules: string[], graphs: mut<Graphs>) {
        design();
    }
    /** Identify the inputs of the selected documentation before building it. */
    inputs(graphs: Graphs): Trace[] {
        design();
    }
    /** Read the matching Rustdoc JSON after a store miss. */
    documentation(graphs: Graphs): Json {
        design();
    }
}
