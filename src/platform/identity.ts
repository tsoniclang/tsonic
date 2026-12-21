import { Choice } from "./choice.js";
import { isUint32, type uint32 } from "./core.js";

export type CredentialFailure = "domain" | "owner";

export class Authority {
    issue<Domain extends string>(domain: Domain, position: uint32): Credential<Domain> {
        return new Credential(this, domain, position);
    }

    read<Domain extends string>(domain: Domain, value: Credential<NoInfer<Domain>>): Choice<uint32, CredentialFailure> {
        return Credential.inspect(this, domain, value);
    }
}

export class Credential<in out Domain extends string> {
    readonly #owner: Authority;
    readonly #domain: Domain;
    readonly #position: uint32;

    constructor(owner: Authority, domain: Domain, position: uint32) {
        if (!isUint32(position)) throw new RangeError("Invalid credential position");
        this.#owner = owner;
        this.#domain = domain;
        this.#position = position;
    }

    same(other: Credential<Domain>): boolean {
        return typeof other === "object" && other !== null && #owner in other
            && this.#owner === other.#owner && this.#domain === other.#domain
            && this.#position === other.#position;
    }

    static inspect(owner: Authority, domain: string, value: unknown): Choice<uint32, CredentialFailure> {
        if (typeof value !== "object" || value === null || !(#owner in value) || value.#domain !== domain) {
            return Choice.right("domain");
        }
        if (value.#owner !== owner) return Choice.right("owner");
        return Choice.left(value.#position);
    }
}
