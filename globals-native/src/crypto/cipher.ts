import type { CipherParams } from "./operations";
import type { NativeCryptoKey } from "./handles";
import { failInvalid } from "./validation";

export declare class NativeCipher implements ImplicitlyCopyable {
    private constructor();
}

declare function nativeCipher(mode: string, vector: owned<uint8[]>, extra: owned<uint8[]>, amount: int32): NativeCipher;
export declare function cipherBytes(options: NativeCipher, key: NativeCryptoKey, data: owned<uint8[]>, encrypt: boolean): Task<uint8[]>;

function supplied(bytes: owned<uint8[] | null>): uint8[] {
    if (bytes === null) return [];
    return move(bytes);
}

export function cipherOptions(params: owned<CipherParams>): NativeCipher {
    const { name, iv, counter, counterLength, additionalData, tagLength, label } = move(params);
    if (name === "AES-CBC") {
        if (iv === null || iv.count !== 16) failInvalid("AES-CBC requires an IV of 16 bytes");
        return nativeCipher(name, move(iv), [], 0);
    }
    if (name === "AES-CTR") {
        const bits = counterLength ?? 0;
        if (counter === null || counter.count !== 16 || bits < 1 || bits > 128) {
            failInvalid("Invalid AES-CTR counter or length");
        }
        return nativeCipher(name, move(counter), [], bits);
    }
    if (name === "AES-GCM") {
        const bits = tagLength ?? 128;
        if (bits !== 32 && bits !== 64 && bits !== 96 && bits !== 104 && bits !== 112 && bits !== 120 && bits !== 128) {
            failInvalid("Invalid AES-GCM tag length");
        }
        if (iv === null || iv.count < 12) failInvalid("AES-GCM requires an IV of at least 12 bytes");
        return nativeCipher(name, move(iv), supplied(move(additionalData)), bits);
    }
    return nativeCipher(name, [], supplied(move(label)), 0);
}
