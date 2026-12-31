import { webSocketAccept } from "common:network/accept";
import { AnyARecord, AnyAaaaRecord } from "common:network/dns/records";
import { asciiRun } from "common:network/framing";
import { chunkSize, trimOWS } from "common:network/headers";
import { integrityDigest } from "common:network/integrity";
import { isIP } from "common:network/ip";
import { token } from "common:network/token";
import { toBytes } from "common:text";

export function main(): void {
    const v4 = new AnyARecord("192.0.2.1", 30);
    const v6 = new AnyAaaaRecord("2001:db8::1", 60);
    if (v4.type !== "A" || v6.type !== "AAAA" || v4.ttl + v6.ttl !== 90) {
        throw new Error("record");
    }
    if (isIP(v4.address) !== 4 || isIP(v6.address) !== 6 || isIP("192.0.2.256") !== 0) {
        throw new Error("family");
    }
    const line = "abc: xyz".toBytes();
    if (asciiRun(line, 58) !== 3 || !token(45) || token(58)) {
        throw new Error("field boundary");
    }
    if (trimOWS(" \tx y\t") !== "x y" || chunkSize("1f") !== 31) {
        throw new Error("field contents");
    }
    if (webSocketAccept("dGhlIHNhbXBsZSBub25jZQ==") !== "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=") {
        throw new Error("WebSocket accept");
    }
    const data = "abc".toBytes();
    const digest = integrityDigest(data, 256);
    if (digest.len() !== 32 || digest[0] !== 0xba || digest[31] !== 0xad) {
        throw new Error("integrity");
    }
}
