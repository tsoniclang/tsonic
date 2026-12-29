import { endsWith, startsWith } from "common:text";
import { fileURLToPath, pathToFileURL } from "node:url";
import { cwd, stdout } from "node:process";

export function main(): void {
    const base = cwd();
    const baseUrl = pathToFileURL(base);
    if (baseUrl.protocol() !== "file:" || baseUrl.origin() !== "null") throw new Error("base url");
    if (fileURLToPath(baseUrl.href()) !== base) throw new Error("cwd roundtrip");
    stdout().write("cwd roundtrip\n");

    const relativeUrl = pathToFileURL("sub dir/café.txt");
    const relativeHref = relativeUrl.href();
    if (!relativeHref.startsWith("file:")) throw new Error("relative scheme");
    if (!relativeHref.endsWith("/sub%20dir/caf%C3%A9.txt")) throw new Error("relative encoding");
    if (pathToFileURL(fileURLToPath(relativeHref)).href() !== relativeHref) throw new Error("relative roundtrip");
    stdout().write("relative roundtrip\n");

    let baseHref = baseUrl.href();
    if (!baseHref.endsWith("/")) {
        baseHref = baseHref + "/";
    }
    const encodedHref = baseHref + "caf%C3%A9%20dir/%F0%9D%84%9E.txt";
    const decoded = fileURLToPath(encodedHref);
    const expected = fileURLToPath(pathToFileURL("café dir/𝄞.txt").href());
    if (decoded !== expected) throw new Error("utf8 decode");
    if (pathToFileURL(decoded).href() !== encodedHref) throw new Error("decode roundtrip");
    stdout().write("utf8 decode\n");

    const special = pathToFileURL("a#b?c.txt");
    if (!special.href().endsWith("/a%23b%3Fc.txt")) throw new Error("file encoding");
    if (fileURLToPath(special.href()) !== fileURLToPath(pathToFileURL("a#b?c.txt").href())) throw new Error("special roundtrip");
    stdout().write("file encoding\n");

    let accepted = false;
    let code = false;
    try {
        const ignored = fileURLToPath("https://example.test/file.txt");
        if (ignored !== "") accepted = true;
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_URL_SCHEME:")) throw new Error("wrong scheme code");
        code = true;
    }
    if (accepted || !code) throw new Error("wrong scheme accepted");
    stdout().write("wrong scheme rejected\n");

    let malformed = false;
    let malformedCode = false;
    try {
        const ignored = fileURLToPath("not a url");
        if (ignored !== "") malformed = true;
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_URL:")) throw new Error("invalid url code");
        malformedCode = true;
    }
    if (malformed || !malformedCode) throw new Error("invalid file url accepted");
    stdout().write("malformed rejected\n");
}
