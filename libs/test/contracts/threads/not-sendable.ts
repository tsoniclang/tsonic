import { spawn } from "common:threads";
import { ThreadBound } from "lang:capabilities";

class Window implements ThreadBound {}

function visit(window: owned<Window>): void {}

// Refuse transfer of the captured Window, even though the result is void.
export function main(): void {
    const window = new Window();
    spawn(() => visit(move(window)));
}
