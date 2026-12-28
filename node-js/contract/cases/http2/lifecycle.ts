import { startsWith } from "common:text";
import { createServer, ServerOptions, Settings } from "node:http2";
import { stdout } from "node:process";

async function checkUnstarted(): Task<void> {
    const server = createServer(new ServerOptions());
    if (server.address() !== null) throw new Error("default address");
    let message = "";
    try {
        await server.close();
    } catch (error) {
        message = error.message;
    }
    if (!message.startsWith("ERR_SERVER_NOT_RUNNING:")) throw new Error("close before listen");
}

async function checkLifecycle(): Task<void> {
    let options = new ServerOptions();
    options.peerMaxConcurrentStreams = 8;
    const server = createServer(options);
    const at = await server.listen(0, "127.0.0.1");
    const address = server.address();
    if (address === null || address.port !== at.port) throw new Error("address");
    let message = "";
    try {
        await server.listen(0, "127.0.0.1");
    } catch (error) {
        message = error.message;
    }
    if (!message.startsWith("ERR_SERVER_ALREADY_LISTEN:")) throw new Error("listen twice");
    await server.close();
    await server.close();
    if (server.address() !== null) throw new Error("address after close");
}

function checkInitialWindow(): void {
    let settings = new Settings();
    settings.initialWindowSize = 2147483648;
    let options = new ServerOptions();
    options.settings = move(settings);
    let message = "";
    try {
        createServer(options);
    } catch (error) {
        message = error.message;
    }
    if (!message.startsWith("ERR_HTTP2_INVALID_SETTING_VALUE:")) throw new Error("initialWindowSize");
}

function checkMaxFrameSize(): void {
    let settings = new Settings();
    settings.maxFrameSize = 16777216;
    let options = new ServerOptions();
    options.settings = move(settings);
    let message = "";
    try {
        createServer(options);
    } catch (error) {
        message = error.message;
    }
    if (!message.startsWith("ERR_HTTP2_INVALID_SETTING_VALUE:")) throw new Error("maxFrameSize");
}

export async function main(): Task<void> {
    await checkUnstarted();
    await checkLifecycle();
    checkInitialWindow();
    checkMaxFrameSize();
    stdout().write("http2-state ok\n");
}
