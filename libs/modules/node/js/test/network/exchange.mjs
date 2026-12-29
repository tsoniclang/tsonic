import assert from "node:assert/strict";
import { Agent, get } from "node:http";
import { hrtime } from "node:process";

function reply(agent, port, name, bytes) {
    return new Promise((resolve, reject) => {
        const request = get({ host: "127.0.0.1", port, path: "/" + name, agent }, response => {
            let count = 0;
            response.on("data", part => {
                if (!part.equals(bytes.subarray(count, count + part.length))) {
                    reject(new Error("wrong HTTP bytes"));
                }
                count += part.length;
            });
            response.once("error", reject);
            response.once("end", () => {
                if (response.statusCode !== 200 || count !== bytes.length) {
                    reject(new Error("wrong HTTP reply"));
                } else {
                    resolve(count);
                }
            });
        });
        request.once("error", reject);
        request.setTimeout(5000, () => request.destroy(new Error("no HTTP reply")));
    });
}

export function server(port, close) {
    assert(Number.isInteger(port) && port > 0);
    const agent = new Agent({ keepAlive: true, maxSockets: 1 });
    return {
        async close() {
            await reply(agent, port, "stop", Buffer.from("ok"));
            agent.destroy();
            await close();
        },
        async sample(name) {
            const bytes = Buffer.alloc(name === "small" ? 32 : 8 * 1024 * 1024, 65);
            const count = name === "small" ? 2000 : 1;
            let result = 0;
            const start = hrtime.bigint();
            for (let i = 0; i < count; i++) {
                result += await reply(agent, port, name, bytes);
            }
            return { ns: Number(hrtime.bigint() - start), result };
        },
    };
}
