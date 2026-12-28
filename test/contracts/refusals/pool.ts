import { pooled } from "common:threads";
import { ThreadBound } from "lang:capabilities";

class Window implements ThreadBound {}
function close(window: owned<Window>): void {}

export async function main(): Task<void> {
    const window = new Window();
    await pooled<void>(() => close(move(window)));
}
