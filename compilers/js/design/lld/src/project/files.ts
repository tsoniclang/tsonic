import { design } from "../../design.js";
import { type owned } from "@platform/core";
import type { List } from "@platform/list";

export class JavaScriptFile {
    readonly path: string;
    readonly text: string;
    readonly sources: List<string> | null;
    readonly mappings: string;

    constructor(path: string, text: string, sources: owned<List<string> | null>, mappings: string) {
        design();
    }
}
