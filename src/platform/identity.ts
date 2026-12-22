import { chooseLeft, chooseRight, type Choice } from "./choice.js";
import { type ImplicitlyCopyable, invalidRange, isUint32, type uint32 } from "./core.js";

class Authority<in out _Key> {
    readonly #domain: string;
    readonly #stamp = Symbol();

    private constructor(domain: string) {
        this.#domain = domain;
    }

    static createAuthority<Key>(domain: string): Authority<Key> {
        return new Authority<Key>(domain);
    }

    static stamp<Key>(owner: Authority<Key>): symbol { return owner.#stamp; }
    static domain<Key>(owner: Authority<Key>): string { return owner.#domain; }
}

const stamp = Authority.stamp;
const domain = Authority.domain;

class Credential<in out Key> implements ImplicitlyCopyable {
    readonly #owner: symbol;
    readonly #domain: string;
    readonly #position: uint32;

    private constructor(owner: Authority<Key>, position: uint32) {
        if (!isUint32(position)) invalidRange("Invalid credential position");
        this.#owner = stamp(owner);
        this.#domain = domain(owner);
        this.#position = position;
    }

    static issueCredential<Key>(owner: Authority<Key>, position: uint32): Credential<Key> {
        return new Credential<Key>(owner, position);
    }

    static sameCredential<Key>(left: Credential<Key>, right: Credential<Key>): boolean {
        return typeof left === "object" && left !== null && #owner in left
            && typeof right === "object" && right !== null && #owner in right
            && left.#owner === right.#owner && left.#position === right.#position;
    }

    same(other: Credential<Key>): boolean { return sameCredential(this, other); }

    // The failure arm answers whether the credential belongs to a peer in this domain.
    static inspectCredential<Key>(owner: Authority<Key>, value: Credential<Key>): Choice<uint32, boolean> {
        if (typeof value !== "object" || value === null || !(#owner in value) || domain(owner) !== value.#domain) {
            return chooseRight<uint32, boolean>(false);
        }
        if (value.#owner !== stamp(owner)) return chooseRight<uint32, boolean>(true);
        return chooseLeft<uint32, boolean>(value.#position);
    }
}

// The public credential can expose its constructor in the seed. Capture the
// operations here so replacing a static property cannot intercept the issuer.
export type { Authority, Credential };
export const createAuthority = Authority.createAuthority;
export const issueCredential = Credential.issueCredential;
export const inspectCredential = Credential.inspectCredential;
export const sameCredential = Credential.sameCredential;
