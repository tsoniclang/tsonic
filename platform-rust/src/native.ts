import { Command } from "std::process";
import { prepare as prepareSpawn } from "./native.rs";

export { Previous, install, restore } from "./native.rs";

export function prepare(command: mut<Command>, source: int32, detached: boolean): void {
    prepareSpawn(command, source, detached);
}
