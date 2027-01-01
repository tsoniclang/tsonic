import { createList, type List } from "@platform/list";
import { move, type owned } from "@platform/core";

// A function that the caller of the output can use: its module as a path with points, its name there and in the source, and
// whether it can fail and whether it returns a task.
export class RustExport {
    task: boolean;
    types: List<string>;
    readonly name: string;
    readonly module: string;
    readonly symbol: string;
    readonly fails: boolean;
    readonly waits: boolean;

    constructor(name: owned<string>, module: owned<string>, symbol: owned<string>, fails: boolean, waits: boolean) {
        this.types = createList<string>();
        this.name = name;
        this.module = module;
        this.symbol = symbol;
        this.fails = fails;
        this.waits = waits;
        this.task = false;
    }
}

// The facts of the output. The command supplies the versions and the packages read by libraries/describe.
export class RustManifest {
    // Whether there is a `main.rs`. A library has none.
    readonly start: boolean;
    files: List<string>;
    exports: List<RustExport>;
    types: List<RustPublicType>;

    constructor(start: boolean, files: owned<List<string>>, exports: owned<List<RustExport>>) {
        this.types = createList<RustPublicType>();
        this.start = start;
        this.files = move(files);
        this.exports = move(exports);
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
        this.name = name;
        this.category = category;
        this.origin = origin;
        this.parts = createList<string>();
        this.extended = false;
        this.nativeOwner = false;
        this.aliases = createList<string>();
    }
}
