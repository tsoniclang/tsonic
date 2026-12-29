import { startsWith } from "common:text";
import { createServer, RequestOptions, ServerOptions, request } from "node:http";
import { stdout } from "node:process";

export function main(): void {
    let options = new ServerOptions();
    options.headersTimeout = 3000;
    options.requestTimeout = 2000;

    let headersErrorMessage: string = "";
    try {
        createServer(options);
    } catch (error) {
        headersErrorMessage = error.message;
    }
    if (!headersErrorMessage.startsWith("ERR_OUT_OF_RANGE:")) {
        throw new Error("expected ERR_OUT_OF_RANGE for headersTimeout");
    }

    let protocolErrorMessage: string = "";
    try {
        request("https://127.0.0.1");
    } catch (error) {
        protocolErrorMessage = error.message;
    }
    if (!protocolErrorMessage.startsWith("ERR_INVALID_PROTOCOL:")) {
        throw new Error("expected ERR_INVALID_PROTOCOL");
    }

    let urlErrorMessage: string = "";
    try {
        request("invalid");
    } catch (error) {
        urlErrorMessage = error.message;
    }
    if (!urlErrorMessage.startsWith("ERR_INVALID_URL:")) {
        throw new Error("expected ERR_INVALID_URL");
    }

    let invalid = new RequestOptions("127.0.0.1", 1);
    invalid.path = "/a b";
    try { request(invalid); throw new Error("invalid path accepted"); }
    catch (error) { if (!error.message.startsWith("ERR_UNESCAPED_CHARACTERS:")) throw move(error); }

    stdout().write("request-errors ok\n");
}
