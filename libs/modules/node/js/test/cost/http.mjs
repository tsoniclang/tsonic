import { createServer } from "node:http";
import { Buffer } from "node:buffer";

const server = createServer((request, response) => {
    if (request.url === "/stop") {
        response.end("ok", () => server.close());
    } else if (request.url === "/small") {
        response.end(Buffer.alloc(32, 65));
    } else if (request.url === "/large") {
        response.end(Buffer.alloc(8388608, 65));
    } else {
        throw new Error("unexpected request");
    }
});
server.listen(0, "127.0.0.1", () => console.log(server.address().port));
