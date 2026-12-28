import { startsWith, toBytes } from "common:text";
import { crypto } from "js:crypto";
import { console } from "js:console";

export async function main(): Task<void> {
    const subtle = crypto.subtle();
    const one = await subtle.digest("sha-1", "abc".toBytes());
    const two = await subtle.digest("ShA-256", "abc".toBytes());
    const three = await subtle.digest("SHA-384", "abc".toBytes());
    const four = await subtle.digest("SHA-512", "abc".toBytes());
    if (one.len() !== 20 || one[0] !== 0xa9 || one[19] !== 0x9d) throw new Error("SHA-1");
    if (two.len() !== 32 || two[0] !== 0xba || two[31] !== 0xad) throw new Error("SHA-256");
    if (three.len() !== 48 || three[0] !== 0xcb || three[47] !== 0xa7) throw new Error("SHA-384");
    if (four.len() !== 64 || four[0] !== 0xdd || four[63] !== 0x9f) throw new Error("SHA-512");
    try {
        await subtle.digest("sha256", "abc".toBytes());
        throw new Error("accepted a Node-only name");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
    console.log("web digests");
}
