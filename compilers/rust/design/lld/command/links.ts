/** [lld]
 * Owns: The Rust backend command for links.
 * Pass a closed file binding through declaration matching before supplying the selected conversions.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { type Assembly } from "@program/rows/program";
import { Output } from "@command/output/output";
import { Refusal } from "@program/targets/refusal";
import { Reader } from "../reader/describe";
import { Selected } from "../src/selection/exports";
import { RustOptions } from "../src/selection/options";

export function reportEmission(output: mut<Output>, reason: Refusal): void {
    design();
}

export class Bindings {
    constructor() {
        design();
    }

    prepare(
        this: mut<Bindings>,
        reader: Reader,
        assembly: mut<Assembly>,
        options: mut<RustOptions>,
        output: mut<Output>,
    ): Selected | null {
        design();
    }
}
