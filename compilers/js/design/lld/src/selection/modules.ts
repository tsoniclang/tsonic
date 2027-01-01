import { design } from "../../design.js";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { IdList } from "@base/identity/list";
import type { ModuleConstantKey } from "@core/storage/key";
import type { Selection } from "@program/targets/publication/select";
import type { Program } from "@program/rows/program";
import type { ModuleId } from "@source/project";
import { type borrow, type uint32 } from "@platform/core";

/** [lld] Escape URL delimiters once when linking a logical output path. Keep the disk spelling in the manifest. */
export function urlPath(path: string): string {
    design();
}

export class OutputModule {
    readonly module: ModuleId;
    readonly stem: string;
    readonly types: string;
    readonly path: string;
    /** [lld] Selected host numbers. Include bound helpers as distinct definitions, never a device-only id. */
    functions: Uint32Vector;
    constants: IdList<ModuleConstantKey>;
    notes: Uint32Vector;

    constructor(module: ModuleId, stem: string) {
        design();
    }

    /** [lld] Shortest relative ES specifier from this module to a root-relative output path. Protect URL delimiters in path components. */
    relative(path: string): string {
        design();
    }

    /** [lld] Rebase an already encoded relative native link supplied for the output root. Keep bare and absolute specifiers. */
    library(specifier: string): string {
        design();
    }
}

/** [lld] Group selected definitions by the shared logical path of their declaring module, reserving the output root names consistently across packages and preserving every hostNumber beside the ordinary closed instances. Lexical closures belong to their creation sites. */
export class OutputModules {
    constructor(program: Program, selection: Selection) {
        design();
    }

    count(): uint32 {
        design();
    }
    at(file: uint32): borrow<OutputModule, this> {
        design();
    }

    position(module: ModuleId): uint32 {
        design();
    }

    path(module: ModuleId): string {
        design();
    }
}
