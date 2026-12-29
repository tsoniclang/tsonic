import { slot, process, thread, executor } from "common:threads";

// Refuse the indicated use. Process storage excludes ThreadBound values.
import { ThreadBound } from "lang:capabilities";
class Private implements ThreadBound {}
export function main(): void {
    slot<Private>(process, () => new Private());
}
