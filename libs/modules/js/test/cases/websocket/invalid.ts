import { startsWith } from "common:text";
import { WebSocket } from "js:websocket";
import { console } from "js:console";
export function main(): void {
    try { const socket = new WebSocket("invalid"); } catch (error) {
        if (error.message.startsWith("ERR_NOT_SUPPORTED:")) {
            console.log("unsupported");
            return;
        }
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
        console.log("invalid");
    }
    for (const address of ["http://127.0.0.1/#fragment", "https://127.0.0.1/#fragment"]) {
        let failed = false;
        try { const socket = new WebSocket(address); }
        catch (error) { failed = error.message.startsWith("ERR_INVALID_ARG_VALUE:"); }
        if (!failed) throw new Error("fragment");
    }
    const protocols: string[] = ["dup", "dup"];
    try { const socket = new WebSocket("ws://127.0.0.1:0", protocols); } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
        console.log("duplicate");
    }
}
