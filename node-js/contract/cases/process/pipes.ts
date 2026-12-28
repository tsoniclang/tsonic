import { startsWith } from "common:text";
import { stderr, stdin, stdout } from "node:process";

function expectErrorCode(prefix: string, action: () => void): void {
    let threw = false;
    try {
        action();
    } catch (error) {
        threw = true;
        if (!error.message.startsWith(prefix + ":")) {
            throw new Error("expected " + prefix + ", got " + error.message);
        }
    }
    if (!threw) {
        throw new Error("expected " + prefix);
    }
}

export function main(): void {
    const diagnostic = stderr();
    if (diagnostic.hasColors()) {
        throw new Error("stderr reported colors");
    }
    expectErrorCode("ERR_TTY_INIT_FAILED", (): void => {
        diagnostic.getColorDepth();
    });
    const drain = diagnostic.onDrain((): void => {
        throw new Error("unexpected stderr drain");
    });
    const failed = diagnostic.onError((error: Error): void => {
        throw new Error(error.message);
    });
    const resized = diagnostic.onResize((): void => {
        throw new Error("unexpected stderr resize");
    });
    if (drain.isClosed() || failed.isClosed() || resized.isClosed()) {
        throw new Error("stderr subscription closed");
    }
    drain.close();
    failed.close();
    resized.close();
    if (!drain.isClosed() || !failed.isClosed() || !resized.isClosed()) {
        throw new Error("stderr subscription not closed");
    }
    const input = stdin();
    expectErrorCode("ERR_TTY_INIT_FAILED", (): void => {
        input.setRawMode(false);
    });
    input.close();
    expectErrorCode("ERR_INVALID_STATE", (): void => {
        input.setRawMode(false);
    });
    stdout().write("process-pipes ok\n");
}
