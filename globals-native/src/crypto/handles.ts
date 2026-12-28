import { NativeCryptoKey } from "platform:crypto/handles";
export { NativeSubtleCrypto, NativeCryptoKey } from "platform:crypto/handles";

// The opaque platform Web Crypto handles shared by the crypto wrappers.

export class KeyInput {
    value: NativeCryptoKey | null;

    constructor() {
        this.value = null;
    }
}
