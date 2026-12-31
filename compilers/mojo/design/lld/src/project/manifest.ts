import { design } from "../../design.js";
import type { TypeKind } from "@types/rows/type-names";
import { type List } from "@platform/list";
import { type ImplicitlyCopyable, type owned } from "@platform/core";

export class ExportName implements ImplicitlyCopyable {
    readonly root: string;
    readonly name: string;

    constructor(root: string, name: string) {
        design();
    }
}

export class MojoExport implements ImplicitlyCopyable {
    readonly root: string;
    readonly name: string;
    readonly module: string;
    readonly symbol: string;
    readonly fails: boolean;
    readonly waits: boolean;

    constructor(source: ExportName, module: string, symbol: string, fails: boolean, waits: boolean) {
        design();
    }
}

export class MojoType {
    readonly module: string;
    readonly name: string;
    readonly kind: TypeKind;
    readonly origin: string | null;
    readonly extended: boolean;
    parts: List<string>;
    aliases: List<string>;

    constructor(module: string, name: string, kind: TypeKind, origin: string | null, extended: boolean) {
        design();
    }
}

export class MojoManifest {
    readonly start: boolean;
    readonly files: List<string>;
    readonly exports: List<MojoExport>;
    readonly types: List<MojoType>;

    constructor(
        start: boolean,
        files: owned<List<string>>,
        exports: owned<List<MojoExport>>,
        types: owned<List<MojoType>>,
    ) {
        design();
    }
}
