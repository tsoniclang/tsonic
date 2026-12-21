import { chooseLeft, chooseRight, type Choice } from "./choice.js";
import { invalidRange, isUint32, type uint32 } from "./core.js";

export type CredentialFailure = "domain" | "owner";

export class Authority<in out Key> {
    readonly #domain: string;

    constructor(domain: string) {
        this.#domain = domain;
    }

    issue(position: uint32): Credential<Key> {
        return new Credential(this, position);
    }

    read(value: Credential<Key>): Choice<uint32, CredentialFailure> {
        return inspectCredential(this, value);
    }

    static sameDomain<Key>(left: Authority<Key>, right: Authority<Key>): boolean {
        return typeof left === "object" && left !== null && #domain in left
            && typeof right === "object" && right !== null && #domain in right && left.#domain === right.#domain;
    }
}

const sameDomain = Authority.sameDomain;

export class Credential<in out Key> {
    readonly #owner: Authority<Key>;
    readonly #position: uint32;

    constructor(owner: Authority<Key>, position: uint32) {
        if (!isUint32(position)) invalidRange("Invalid credential position");
        this.#owner = owner;
        this.#position = position;
    }

    same(other: Credential<Key>): boolean {
        return typeof other === "object" && other !== null && #owner in other
            && this.#owner === other.#owner && this.#position === other.#position;
    }

    static inspect<Key>(owner: Authority<Key>, value: Credential<Key>): Choice<uint32, CredentialFailure> {
        if (typeof value !== "object" || value === null || !(#owner in value) || !sameDomain(owner, value.#owner)) {
            return chooseRight<uint32, CredentialFailure>("domain");
        }
        if (value.#owner !== owner) return chooseRight<uint32, CredentialFailure>("owner");
        return chooseLeft<uint32, CredentialFailure>(value.#position);
    }
}

// A reader can reach the credential constructor. Keep the inspection
// function bound here so replacing a public property cannot intercept an issuer.
const inspectCredential = Credential.inspect;
