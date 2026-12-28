import { URL, URLSearchParams, URLSearchParamsEntry, console } from "js:globals";

function checkURL(): void {
    const url = new URL("https://user:pass@example.com:8080/dir/page?b=2&a=1#frag");
    if (url.protocol() !== "https:") throw new Error("URL.protocol mismatch: " + url.protocol());
    if (url.username() !== "user") throw new Error("URL.username mismatch: " + url.username());
    if (url.password() !== "pass") throw new Error("URL.password mismatch: " + url.password());
    if (url.hostname() !== "example.com") throw new Error("URL.hostname mismatch: " + url.hostname());
    if (url.port() !== "8080") throw new Error("URL.port mismatch: " + url.port());
    if (url.host() !== "example.com:8080") throw new Error("URL.host mismatch: " + url.host());
    if (url.origin() !== "https://example.com:8080") throw new Error("URL.origin mismatch: " + url.origin());
    if (url.pathname() !== "/dir/page") throw new Error("URL.pathname mismatch: " + url.pathname());
    if (url.hash() !== "#frag") throw new Error("URL.hash mismatch: " + url.hash());
    const expectedURL = "https://user:pass@example.com:8080/dir/page?b=2&a=1#frag";
    if (url.href() !== expectedURL) throw new Error("URL.href mismatch: " + url.href());
    if (url.toString() !== expectedURL) throw new Error("URL.toString mismatch: " + url.toString());
    if (url.toJSON() !== expectedURL) throw new Error("URL.toJSON mismatch: " + url.toJSON());
}

function checkURLSearchParams(): void {
    const empty = new URLSearchParams();
    if (empty.size() !== 0) throw new Error("URLSearchParams empty size mismatch");
    if (empty.toString() !== "") throw new Error("URLSearchParams empty toString mismatch");
    if (empty.has("x")) throw new Error("URLSearchParams empty has mismatch");
    if (empty.get("x") !== null) throw new Error("URLSearchParams empty get mismatch");
    const emptyKeys = empty.keys();
    if (emptyKeys.count !== 0) throw new Error("URLSearchParams empty keys mismatch");
    const emptyValues = empty.values();
    if (emptyValues.count !== 0) throw new Error("URLSearchParams empty values mismatch");

    let params = new URLSearchParams("b=2&a=1&a=3");
    if (params.size() !== 3) throw new Error("URLSearchParams size mismatch: " + params.toString());
    if (!params.has("b") || !params.has("a") || params.has("c")) throw new Error("URLSearchParams has mismatch");
    const firstA = params.get("a");
    if (firstA === null) throw new Error("URLSearchParams get a returned null");
    if (firstA !== "1") throw new Error("URLSearchParams get a mismatch");
    if (params.get("c") !== null) throw new Error("URLSearchParams get missing not null");
    const keys = params.keys();
    if (keys.count !== 3 || keys[0] !== "b" || keys[1] !== "a" || keys[2] !== "a") throw new Error("URLSearchParams keys mismatch");
    const values = params.values();
    if (values.count !== 3 || values[0] !== "2" || values[1] !== "1" || values[2] !== "3") throw new Error("URLSearchParams values mismatch");

    params.forEach((entry: URLSearchParamsEntry): void => {
        console.log(entry.name + "=" + entry.value);
    });

    const entry = new URLSearchParamsEntry("key", "value");
    if (entry.name !== "key") throw new Error("URLSearchParamsEntry name mismatch");
    if (entry.value !== "value") throw new Error("URLSearchParamsEntry value mismatch");

    params.sort();
    if (params.toString() !== "a=1&a=3&b=2") throw new Error("URLSearchParams sort toString mismatch: " + params.toString());
    const sortedKeys = params.keys();
    if (sortedKeys.count !== 3 || sortedKeys[0] !== "a" || sortedKeys[1] !== "a" || sortedKeys[2] !== "b") throw new Error("URLSearchParams sorted keys mismatch");
    const sortedValues = params.values();
    if (sortedValues.count !== 3 || sortedValues[0] !== "1" || sortedValues[1] !== "3" || sortedValues[2] !== "2") throw new Error("URLSearchParams sorted values mismatch");

    params.delete("a");
    if (params.size() !== 1) throw new Error("URLSearchParams delete size mismatch: " + params.toString());
    if (params.has("a")) throw new Error("URLSearchParams delete has mismatch");
    if (params.get("a") !== null) throw new Error("URLSearchParams delete get mismatch");
    if (params.toString() !== "b=2") throw new Error("URLSearchParams delete toString mismatch: " + params.toString());

    console.log("url components ok");
}

export function main(): void {
    checkURL();
    checkURLSearchParams();
}
