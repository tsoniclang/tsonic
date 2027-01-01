/** [lld]
 * Owns: The data of manifest.json.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../design.js";
import { type List } from "@platform/list";
import { type owned } from "@platform/core";

export class RustExport {
    task: boolean;
    types: List<string>;
    readonly name: string;
    readonly module: string;
    readonly symbol: string;
    readonly fails: boolean;
    readonly waits: boolean;

    constructor(name: owned<string>, module: owned<string>, symbol: owned<string>, fails: boolean, waits: boolean) {
        design();
    }
}

export class RustManifest {
    readonly start: boolean;
    files: List<string>;
    exports: List<RustExport>;
    types: List<RustPublicType>;

    constructor(start: boolean, files: owned<List<string>>, exports: owned<List<RustExport>>) {
        design();
    }
}

export class RustPublicType {
    readonly name: string;
    readonly category: string;
    readonly origin: string;
    parts: List<string>;
    aliases: List<string>;
    extended: boolean;
    nativeOwner: boolean;
    constructor(name: owned<string>, category: owned<string>, origin: owned<string>) {
        design();
    }
}
