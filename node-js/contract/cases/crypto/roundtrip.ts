import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { Buffer } from "node:buffer";
import { stdout } from "node:process";

function check(algorithm: string): void {
    const key = randomBytes(32);
    const iv = randomBytes(12);
    const plain = Buffer.from("authenticated contract payload");
    const aad = Buffer.from("contract-aad");

    let cipher = createCipheriv(algorithm, key, iv);
    cipher.setAAD(aad);
    const head = cipher.update(plain);
    const tail = cipher.final();
    const tag = cipher.getAuthTag();
    let encrypted: uint8[][] = [];
    encrypted.add(move(head));
    encrypted.add(move(tail));
    const ciphertext = Buffer.concat(encrypted);
    if (tag.count !== 16 || ciphertext.count !== plain.count) throw new Error("cipher shape");

    let decipher = createDecipheriv(algorithm, key, iv);
    decipher.setAAD(aad);
    decipher.setAuthTag(tag);
    const opened = decipher.update(ciphertext);
    const finished = decipher.final();
    let pieces: uint8[][] = [];
    pieces.add(move(opened));
    pieces.add(move(finished));
    const recovered = Buffer.concat(pieces);
    if (!Buffer.equals(recovered, plain)) throw new Error("round trip");

    let badTag = Buffer.from(tag);
    badTag[0] = badTag[0] === 0 ? 1 : 0;
    for (const supplied of [false, true]) {
        let bad = createDecipheriv(algorithm, key, iv);
        bad.setAAD(aad);
        if (supplied) bad.setAuthTag(badTag);
        bad.update(ciphertext);
        try { bad.final(); throw new Error("authentication accepted"); }
        catch (error) {
            if (error.message !== "Unsupported state or unable to authenticate data") throw move(error);
        }
        try { bad.update(ciphertext); throw new Error("accepted data after failure"); }
        catch (error) { if (!error.message.startsWith("Trying to add data in unsupported state")) throw move(error); }
        try { bad.setAuthTag(tag); throw new Error("accepted a tag after failure"); }
        catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_STATE:")) throw move(error); }
        try { bad.final(); throw new Error("accepted a second final"); }
        catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_STATE:")) throw move(error); }
    }
    stdout().write(algorithm + " roundtrip and authentication checks passed\n");
}

export function main(): void {
    check("aes-256-gcm");
    check("chacha20-poly1305");
}
