import type { ImplicitlyCopyable } from "@platform/core";

// A generated file of the output. The runtime files are copied by the caller.
export class CSharpFile implements ImplicitlyCopyable {
    readonly path: string;
    readonly text: string;

    constructor(path: string, text: string) {
        this.path = path;
        this.text = "#nullable enable annotations\n#nullable disable warnings\n" + text;
    }
}
