import { literal } from "common:pattern";
import { replace, replaceAll, toUppercase } from "common:text";
export function run(text: string): string {
    return text.replace(/a/, (m) => m.text().toUppercase()) + "|" + text.replaceAll(/(?:)/, (m) => "-");
}