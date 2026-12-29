import { Agent, AgentOptions, createServer, get, IncomingMessage, ServerResponse, RequestOptions } from "node:http";
import { text } from "node:stream/consumers";
import { stdout } from "node:process";

async function respond(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    await output.end("hello");
}

export async function main(): Task<void> {
    const server = createServer(respond);
    const address = await server.listen(0, "127.0.0.1");
    let pool = new AgentOptions();
    pool.maxSockets = 1;
    pool.keepAlive = true;
    const agent = new Agent(pool);
    let options = new RequestOptions("127.0.0.1", address.port);
    options.agent = agent.clone();
    const client = get(options);
    const next = get(options);
    const response = await client.response();
    const body = await text(move(response));
    stdout().write(body + "\n");
    const second = await next.response();
    const again = await text(move(second));
    if (again !== body) throw new Error("queued response");
    agent.destroy();
    await server.close();
}
