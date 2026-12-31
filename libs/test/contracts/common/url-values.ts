import { unicodeHost } from "common:url/address";
import { portNumber } from "common:url/authority";
import { standalone } from "common:url/params";
import { required, origin } from "common:url/parser";
import { encodeText, pathSet } from "common:url/percent";
import { writeForm } from "common:url/query";
import { serialize } from "common:url/record";
import { setHash, setPort } from "common:url/setters";

export function main(): void {
    const port: uint32[] = [52, 52, 51];
    if (portNumber(port) !== 443 || unicodeHost("xn--bcher-kva.example") !== "bücher.example") {
        throw new Error("authority");
    }
    const entries = standalone("?k=a+b&k=%2B&blank");
    if (entries.len() !== 3 || entries[0].value !== "a b" || entries[1].value !== "+") {
        throw new Error("search parameter order");
    }
    const query = writeForm(entries);
    if (query !== "k=a+b&k=%2B&blank=") {
        throw new Error("form");
    }
    let url = required("https://EXAMPLE.org:9443/a/../b", null);
    setPort(url, "443");
    setHash(url, "#two words");
    if (origin(url) !== "https://example.org") {
        throw new Error("default port");
    }
    if (serialize(url, query) !== "https://example.org/b?k=a+b&k=%2B&blank=#two%20words") {
        throw new Error("serialized URL");
    }
    if (encodeText("a b", pathSet) !== "a%20b") {
        throw new Error("path escape");
    }
}
