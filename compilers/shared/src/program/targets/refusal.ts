import { appendText, createText, finishText } from "../../platform/unicode.js";
import { Refusal, type SourceSite } from "../rows/program.js";
export { Refusal, SourceSite, siteOf } from "../rows/program.js";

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
