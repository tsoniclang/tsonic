import type { ImplicitlyCopyable } from "@platform/core";

// A generated file of the output.
export class RustFile implements ImplicitlyCopyable {
    readonly path: string;
    readonly text: string;

    constructor(path: string, text: string) {
        this.path = path;
        this.text = text;
    }
}
