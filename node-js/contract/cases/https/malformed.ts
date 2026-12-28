import { createServer, ServerOptions, RequestOptions, get } from "node:https";
import { stdout } from "node:process";

export function main(): void {
    try { createServer(new ServerOptions("bad", "bad")); throw new Error("malformed server"); }
    catch (error) { if (!error.message.startsWith("ERR_OSSL_PEM_NO_START_LINE:")) throw move(error); }
    let wrong = new RequestOptions("127.0.0.1", 1);
    wrong.key = "bad";
    wrong.cert = "bad";
    try { get(wrong); throw new Error("malformed client"); }
    catch (error) { if (!error.message.startsWith("ERR_OSSL_PEM_NO_START_LINE:")) throw move(error); }
    stdout().write("malformed ok\n");
}
