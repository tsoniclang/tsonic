/** [lld]
 * Owns: A generated file.
 * Excludes: Reading verification instructions or deciding program behavior.
 */
import type { List } from "@platform/list";
import type { owned } from "@platform/core";
import { design } from "../../design.js";

export class RustVariant {
    readonly owner: string;
    readonly name: string;
    readonly payload: string;

    constructor(owner: string, name: string, payload: string) {
        design();
    }
}

export class RustFile {
    readonly path: string;
    readonly text: string;
    readonly variants: List<RustVariant>;
    readonly statics: List<string>;

    constructor(path: string, text: string, variants: owned<List<RustVariant>>, statics: owned<List<string>>) {
        design();
    }
}
