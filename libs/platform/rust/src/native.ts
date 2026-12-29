import { attr, native } from "lang:attributes";
import { Command } from "std::process";
import { prepare as prepareSpawn } from "./native/native.rs";

import { Previous, install, restore } from "./native/lib.rs";
export { Previous, install, restore };

attr(
    native({
        requires: {
            text: "Spawn the command once. Pass -1 or hold the exclusive close-on-exec duplicate above 3 open through spawn.",
        },
    }),
);
export function prepare(command: mut<Command>, source: int32, detached: boolean): void {
    prepareSpawn(command, source, detached);
}
