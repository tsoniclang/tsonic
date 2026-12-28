import { StringDecoder } from "string_decoder";

export { ServerHandle } from "../net/handles.mjs";

export class TLSSocketHandle {
    #socket;
    #decoder;

    constructor(socket) {
        this.#socket = socket;
        this.#decoder = new StringDecoder("utf8");
    }

    native() {
        return this.#socket;
    }

    decodeWrite(data) {
        return this.#decoder.write(data);
    }

    decodeEnd() {
        return this.#decoder.end();
    }
}
