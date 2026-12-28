// A second strong reference retains the same host identity independently.
export class Handle {
    #identity;

    constructor(identity) { this.#identity = identity; }
    clone() { return new Handle(this.#identity); }
}
