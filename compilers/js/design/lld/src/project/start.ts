import { design } from "../../design.js";
import { JavaScriptFile } from "./files.js";

export const startPath = "start.mjs";

/** [lld] Quote a root-relative module URL even when the authored path contains URL delimiters. */
export function startModule(path: string, name: string, waits: boolean): JavaScriptFile {
    design();
}
