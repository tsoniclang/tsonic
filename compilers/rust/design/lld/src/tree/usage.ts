/** [lld]
 * Owns: Names, constructors and invocations referenced by Rust declarations and expressions, including public exports.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import { type mut } from "@platform/core";

export class Usage {
    constructor() {
        design();
    }

    name(this: mut<Usage>, path: string): void {
        design();
    }
    names(path: string): boolean {
        design();
    }
    store(this: mut<Usage>, path: string): void {
        design();
    }
    invoke(this: mut<Usage>, path: string): void {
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
