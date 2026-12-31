import { watchOpen, watchNext, watchPort, retireWatch } from "common:fs/bridge";
import { pathMode } from "platform:bridge/mode";
import { close } from "platform:bridge/io";

export function main(): void {
    const state = watchOpen("src/main.ts", "main.ts", false);
    const port = watchPort(state);
    try {
        if (watchNext(state) !== null) {
            throw new Error("unexpected file event");
        }
    } finally {
        try {
            retireWatch(move(state));
        } finally {
            close(port);
        }
    }
    try {
        pathMode("src/absent/subfile", 384);
    } catch {
        return;
    }
    throw new Error("missing file");
}
