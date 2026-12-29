import { once } from "node:events";
import { createServer } from "node:http";

// Keep the first request pending while the program reads its second response.
// This distinguishes cancellation after headers from cancellation before them.
export async function withFetch(run) {
    const pending = new Map();
    let early;
    const seen = new Promise(resolve => {
        early = resolve;
    });

    const server = createServer(async (req, res) => {
        if (req.url === "/wait") {
            await seen;
            res.end("waiting");
            return;
        }
        if (req.url === "/echo") {
            req.pipe(res);
            return;
        }
        if (req.url === "/slow") {
            res.flushHeaders();
            setTimeout(() => res.end("delayed"), 25);
            return;
        }
        if (req.url === "/check") {
            const ended = Promise.all(Array.from(pending.values(), res => once(res, "close")));
            const timeout = setTimeout(() => {
                res.end("still pending " + [...pending.keys()].join(", "));
                for (const open of pending.values()) {
                    open.destroy();
                }
            }, 3000);
            await ended;
            clearTimeout(timeout);
            if (!res.writableEnded) {
                res.end("closed");
            }
            return;
        }
        pending.set(req.url, res);
        res.once("close", () => pending.delete(req.url));
        if (req.url === "/early") {
            early();
        } else {
            res.flushHeaders();
        }
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
        return await run("http://127.0.0.1:" + server.address().port);
    } finally {
        server.close();
        server.closeAllConnections();
    }
}
