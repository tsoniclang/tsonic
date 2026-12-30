import { design } from "../design.js";
import type { JavaScriptRequest } from "../src/selection/request";
import { Output } from "@command/output/output";
import { Plan } from "@command/project/plan";
import { JavaScriptOptions } from "../src/selection/options";
import { Reader } from "./reader";

/** [lld] Decode the export descriptor with libraryExport before passing it with id and form to linkFunction. */
export function link(
    request: JavaScriptRequest,
    plan: Plan,
    options: mut<JavaScriptOptions>,
    reader: mut<Reader>,
    output: mut<Output>,
): void {
    design();
}
