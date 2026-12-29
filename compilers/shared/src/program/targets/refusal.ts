import type { ImplicitlyCopyable } from "../../platform/core.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import type { SourceSite } from "../rows/program.js";
export { SourceSite, siteOf } from "../rows/program.js";

// Why a target cannot emit a program that the frontend accepted. The site is null if the options are the cause.
export class Refusal implements ImplicitlyCopyable {
    readonly code: string;
    readonly message: string;
    readonly site: SourceSite | null;
    related: SourceSite | null;

    constructor(code: string, message: string, site: SourceSite | null) {
        this.code = code;
        this.message = message;
        this.site = site;
        this.related = null;
    }
}

function joined(left: string, right: string): string {
    let text = createText();
    appendText(text, left);
    appendText(text, right);
    return finishText(text);
}

// The program uses something that the target does not have yet. `target` is the beginning of its codes, such as `MOJO`.
export function unsupported(target: string, feature: string, site: SourceSite | null): Refusal {
    return new Refusal(joined(target, "_UNSUPPORTED"), joined("This target does not have it yet: ", feature), site);
}
