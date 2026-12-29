import { move, type owned } from "@platform/core";
import type { List } from "@platform/list";

// Only mapped output has a source list. The indices are those in mappings.
export class JavaScriptFile {
    readonly path: string;
    readonly text: string;
    readonly sources: List<string> | null;
    readonly mappings: string;

    constructor(path: string, text: string, sources: owned<List<string> | null>, mappings: string) {
        this.path = path;
        this.text = text;
        this.sources = move(sources);
        this.mappings = mappings;
    }
}
