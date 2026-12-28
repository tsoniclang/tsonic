import {
    crypto, console, X25519Params, X25519KeyDeriveParams, EcKeyGenParams, EcdhKeyDeriveParams
} from "js:globals";

function compare(left: uint8[], right: uint8[]): void {
    if (left.count !== 32 || right.count !== 32) throw new Error("unexpected length");
    for (let i: uint32 = 0; i < left.count; i += 1) {
        if (left[i] !== right[i]) throw new Error("inconsistent output");
    }
}

export async function main(): Task<void> {
    const api = crypto.subtle();
    const first = await api.generateKey(new X25519Params("X25519"), false, ["deriveBits"]);
    const second = await api.generateKey(new X25519Params("X25519"), false, ["deriveBits"]);
    const left = await api.deriveBits(new X25519KeyDeriveParams("X25519", second.publicKey), first.privateKey, 256);
    const right = await api.deriveBits(new X25519KeyDeriveParams("X25519", first.publicKey), second.privateKey, 256);
    compare(left, right);
    const alice = await api.generateKey(new EcKeyGenParams("ECDH", "P-256"), false, ["deriveBits"]);
    const bob = await api.generateKey(new EcKeyGenParams("ECDH", "P-256"), false, ["deriveBits"]);
    const one = await api.deriveBits(new EcdhKeyDeriveParams("ECDH", bob.publicKey), alice.privateKey, null);
    const two = await api.deriveBits(new EcdhKeyDeriveParams("ECDH", alice.publicKey), bob.privateKey, null);
    compare(one, two);
    console.log("provider agreement");
}
