export class ServerHandle {
    #server;

    constructor(server) {
        this.#server = server;
    }

    native() {
        return this.#server;
    }
}

export { destroySocket as destroySecureSocket } from "../net.mjs";
