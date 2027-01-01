/** [lld]
 * Track read-method use separately for a callable with changing variants. Its path is a method of the same arrow.
 * Register the Plain constructor separately from other stores to the same callable.
 * Owns: Names, constructors and invocations referenced by Rust declarations and expressions, including public exports.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import { type mut } from "@platform/core";

export class Usage {
    constructor() {
        design();
    }

    /** [lld] Register a native type use, including a struct constructor, impl owner, pattern or exported name. */
    name(this: mut<Usage>, path: string): void {
        design();
    }
    names(path: string): boolean {
        design();
    }
    plain(this: mut<Usage>, path: string): void {
        design();
    }
    hasPlain(path: string): boolean {
        design();
    }
    store(this: mut<Usage>, path: string): void {
        design();
    }
    invoke(this: mut<Usage>, path: string): void {
        design();
    }
    invokeShared(this: mut<Usage>, path: string): void {
        design();
    }
    invokesShared(path: string): boolean {
        design();
    }
    constructs(path: string): boolean {
        design();
    }
    invokes(path: string): boolean {
        design();
    }

    include(this: mut<Usage>, part: Usage): void {
        design();
    }
}
