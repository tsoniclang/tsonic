import { design } from "../../design.js";
import { declarations } from "./declarations.js";
import { type List } from "@platform/list";
import { Refusal } from "@program/targets/refusal";
import { type ImplicitlyCopyable, type owned } from "@platform/core";
import { InternalError } from "../selection/diagnostic.js";
import { type JavaScriptOptions, type Profile } from "../selection/options.js";
import type { JavaScriptRequest } from "../selection/request.js";
import { JavaScriptFile } from "./files.js";
import { type JavaScriptBinding, type JavaScriptExport } from "./manifest.js";

export { JavaScriptFile } from "./files.js";

export class Startup implements ImplicitlyCopyable {
    readonly profile: string;
    readonly launcher: string | null;

    constructor(profile: Profile, launcher: string | null) {
        design();
    }
}

export class JavaScriptProject {
    declarations: List<JavaScriptFile>;
    readonly files: List<JavaScriptFile>;
    readonly runtime: List<string>;
    readonly profile: string;
    readonly launcher: string | null;
    readonly exports: List<JavaScriptExport>;
    readonly bindings: List<JavaScriptBinding>;

    constructor(
        files: owned<List<JavaScriptFile>>,
        runtime: owned<List<string>>,
        startup: Startup,
        exports: owned<List<JavaScriptExport>>,
        bindings: owned<List<JavaScriptBinding>>,
    ) {
        design();
    }
}

export class JavaScriptEmission {
    readonly project: JavaScriptProject | null;
    readonly diagnostic: Refusal | null;
    readonly internal: InternalError | null;

    constructor(
        project: owned<JavaScriptProject | null>,
        diagnostic: Refusal | null,
        internal: owned<InternalError | null>,
    ) {
        design();
    }
}

/** [lld] Use the same selected entries and signature results for the start module, manifest and declaration files. */
export function emitProject(request: JavaScriptRequest, options: JavaScriptOptions): JavaScriptEmission {
    design();
}
