import { chooseLeft, chooseRight, type Choice } from "./choice.js";
import { type ImplicitlyCopyable, invalidRange, isUint32, type uint32 } from "./core.js";

class Authority<in out Key> {
    readonly #domain: string;

    private constructor(domain: string) {
        this.#domain = domain;
    }

    static createAuthority<Key>(domain: string): Authority<Key> {
        return new Authority<Key>(domain);
    }

    #matches(other: Authority<Key>): boolean {
        return typeof other === "object" && other !== null && #domain in other && this.#domain === other.#domain;
    }

    static sameDomain<Key>(left: Authority<Key>, right: Authority<Key>): boolean {
        return typeof left === "object" && left !== null && #domain in left && left.#matches(right);
    }
}

const sameDomain = Authority.sameDomain;

class Credential<in out Key> implements ImplicitlyCopyable {
    readonly #owner: Authority<Key>;
    readonly #position: uint32;

    private constructor(owner: Authority<Key>, position: uint32) {
        if (!isUint32(position)) invalidRange("Invalid credential position");
        this.#owner = owner;
        this.#position = position;
    }

    static issueCredential<Key>(owner: Authority<Key>, position: uint32): Credential<Key> {
        return new Credential<Key>(owner, position);
    }

    same(other: Credential<Key>): boolean {
        return typeof other === "object" && other !== null && #owner in other
            && this.#owner === other.#owner && this.#position === other.#position;
    }

    // The failure arm answers whether the credential belongs to a peer in this domain.
    static inspectCredential<Key>(owner: Authority<Key>, value: Credential<Key>): Choice<uint32, boolean> {
        if (typeof value !== "object" || value === null || !(#owner in value) || !sameDomain(owner, value.#owner)) {
            return chooseRight<uint32, boolean>(false);
        }
        if (value.#owner !== owner) return chooseRight<uint32, boolean>(true);
        return chooseLeft<uint32, boolean>(value.#position);
    }
}

// The public credential can expose its constructor in the seed. Capture the
// operations here so replacing a static property cannot intercept the issuer.
export type { Authority, Credential };
export const createAuthority = Authority.createAuthority;
export const issueCredential = Credential.issueCredential;
export const inspectCredential = Credential.inspectCredential;
