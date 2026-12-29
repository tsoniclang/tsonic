import type { TypeKind } from "@types/rows/type-names";
import { createList, type List } from "@platform/list";
import { type ImplicitlyCopyable, move, type owned } from "@platform/core";

// The same implementation can be exported from more than one source module.
export class ExportName implements ImplicitlyCopyable {
    readonly root: string;
    readonly name: string;

    constructor(root: string, name: string) {
        this.root = root;
        this.name = name;
    }
}

// A function that the caller of the output can use: its module as a path with points, its name there and in the source, and
// whether it can fail and whether it returns a task.
export class MojoExport implements ImplicitlyCopyable {
    readonly root: string;
    readonly name: string;
    readonly module: string;
    readonly symbol: string;
    readonly fails: boolean;
    readonly waits: boolean;

    constructor(source: ExportName, module: string, symbol: string, fails: boolean, waits: boolean) {
        this.root = source.root;
        this.name = source.name;
        this.module = module;
        this.symbol = symbol;
        this.fails = fails;
        this.waits = waits;
    }
}

// A generated definition visible from a public signature. Its origin is null for an anonymous structure.
export class MojoType {
    readonly module: string;
    readonly name: string;
    readonly kind: TypeKind;
    readonly origin: string | null;
    readonly extended: boolean;
    parts: List<string>;
    aliases: List<string>;

    constructor(module: string, name: string, kind: TypeKind, origin: string | null, extended: boolean) {
        this.module = module;
        this.name = name;
        this.kind = kind;
        this.origin = origin;
        this.extended = extended;
        this.parts = createList<string>();
        this.aliases = createList<string>();
    }
}

// The facts of the output. The command supplies the versions and the packages read by libraries/describe.
export class MojoManifest {
    // Whether there is a `start.mojo`. A library has none.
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
        this.start = start;
        this.files = move(files);
        this.exports = move(exports);
        this.types = move(types);
    }
}
