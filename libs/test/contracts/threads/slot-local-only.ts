import { process, slot } from "common:threads";
import { ThreadBound } from "lang:capabilities";

class Local implements ThreadBound {}

// SEND01. Process publication requires both transfer capabilities.
export function main(): void {
    slot<Local>(process, () => new Local());
}
