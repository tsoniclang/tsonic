import { startsWith } from "common:text";
import { Agent, AgentOptions, METHODS, STATUS_CODES, globalAgent, Headers, validateHeaderName, validateHeaderValue } from "node:http";
import { stdout } from "node:process";

export function main(): void {
    let limits = new AgentOptions();
    limits.maxSockets = 0;
    limits.maxFreeSockets = 0;
    limits.keepAlive = false;
    limits.keepAliveMsecs = 1000;
    limits.timeout = 3000;
    limits.scheduling = "lifo";
    limits.maxTotalSockets = 1;
    const limited = new Agent(limits);
    limited.destroy();
    limits.maxTotalSockets = 0;
    try { new Agent(limits); throw new Error("accepted total"); }
    catch (error) { if (!error.message.startsWith("ERR_OUT_OF_RANGE:")) throw move(error); }
    let options = new AgentOptions();
    options.keepAlive = true;
    options.maxSockets = 2;
    const agent = new Agent(options);
    agent.destroy();
    options.scheduling = "invalid";
    try { const invalid = new Agent(options); } catch (error) { stdout().write("scheduling\n"); }
    const other = new Agent();
    other.destroy();
    const defaults = globalAgent();
    const methods = METHODS();
    const codes = STATUS_CODES();
    if (methods.len() < 10 || !codes.containsKey(200)) throw new Error("tables");
    let headers = new Headers();
    headers.set("X", "a");
    headers.append("x", "b");
    if (headers.names().len() !== 1 || headers.getValues("x").len() !== 2) throw new Error("values");
    headers.remove("x");
    if (headers.has("X")) throw new Error("remove");
    try { validateHeaderName("a b"); } catch (e) { stdout().write("name\n"); }
    try { validateHeaderValue("X", "a\nb"); } catch (e) { stdout().write("value\n"); }
}
