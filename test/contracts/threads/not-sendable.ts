import { ThreadBound } from "lang:capabilities";
import { spawn } from "common:threads";

class Window implements ThreadBound {}

function visit(window: owned<Window>): void {}

// Refuse transfer of the captured Window, even though the result is void.
export function main(): void {
    const window = new Window();
    spawn<void>(() => visit(move(window)));
}
