import { BlockList } from "node:net";
import { coded, holdListeners } from "../events/transport.mjs";
import { StringDecoder } from "string_decoder";

export class ServerHandle {
    #server;
    #state = "unused";

    constructor(server) {
        this.#server = server;
        server.on("listening", () => {
            this.#state = "open";
        });
        server.on("close", () => {
            this.#state = "closed";
        });
    }

    holdListeners() {
        return holdListeners(this.#server);
    }

    native() {
        return this.#server;
    }

    isOpen() {
        return this.#state === "open";
    }

    wasClosed() {
        return this.#state === "closed";
    }
}

export class SocketHandle {
    #socket;
    #decoder;

    constructor(socket) {
        this.#socket = socket;
        this.#decoder = new StringDecoder("utf8");
    }

    holdListeners() {
        return holdListeners(this.#socket);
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

export class BlockListHandle extends BlockList {
    addAddress(address, type) {
        try {
            super.addAddress(address, type);
        } catch (error) {
            throw coded(error);
        }
    }

    addSubnet(network, prefixLength, type) {
        try {
            super.addSubnet(network, prefixLength, type);
        } catch (error) {
            throw coded(error);
        }
    }

    addRange(start, end, type) {
        try {
            super.addRange(start, end, type);
        } catch (error) {
            throw coded(error);
        }
    }
}
