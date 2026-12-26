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

    constructor(name: string, module: string, symbol: string, fails: boolean, waits: boolean) {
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
    readonly files: List<string>;
    readonly exports: List<RustExport>;

    constructor(start: boolean, files: owned<List<string>>, exports: owned<List<RustExport>>) {
        this.start = start;
        this.files = move(files);
        this.exports = move(exports);
    }
}
