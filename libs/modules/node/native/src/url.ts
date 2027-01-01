import { next, contains, endsWith, find, findLast, isEmpty, slice, startsWith, toBytes } from "common:text";
import { URL } from "js:url";
import { formatLegacy, parseLegacy, resolveLegacy, decodeComponent } from "./url/legacy";
import { cleaned } from "common:url/authority";
import { parseHost, unicodeHost } from "common:url/address";
import { addEscape } from "common:text/hex";
import { textOfBytes } from "common:url/percent";
import { resolve as resolvePath } from "./path";
import { HttpUrlOptions, LegacyUrl } from "./url/parts";
export { HttpUrlOptions, LegacyUrl } from "./url/parts";

export function domainToASCII(domain: string): string {
    const input = cleaned(domain, false);
    let end: uint32 = 0;
    while (
        end < input.len() &&
        input[end] !== char("/").code &&
        input[end] !== char("\\").code &&
        input[end] !== char("?").code &&
        input[end] !== char("#").code
    ) {
        end += 1;
    }
    return parseHost(input.slice(0, end), false) ?? "";
}

export function domainToUnicode(domain: string): string {
    return unicodeHost(domainToASCII(domain));
}

export function urlToHttpOptions(url: URL): HttpUrlOptions {
    const username = url.username();
    const password = url.password();
    let auth: string | null = null;
    if (!username.isEmpty() || !password.isEmpty()) {
        auth = decodeComponent(username) + ":" + decodeComponent(password);
    }
    return new HttpUrlOptions(
        url.protocol(),
        stripHostnameBrackets(url.hostname()),
        url.port(),
        url.pathname() + url.search(),
        auth,
    );
}

function stripHostnameBrackets(hostname: string): string {
    if (!hostname.startsWith("[") || !hostname.endsWith("]")) {
        return hostname;
    }
    const open = hostname.find("[");
    if (open === null) {
        return hostname;
    }
    const from = hostname.next(open);
    if (from === null) {
        return hostname;
    }
    const close = hostname.findLast("]");
    if (close === null || from.compare(close) >= 0) {
        return hostname;
    }
    return hostname.slice(from, close);
}

export function fileURLToPath(url: string): string {
    return fileURLToPath(new URL(url));
}

export function fileURLToPath(url: URL): string {
    if (url.protocol() !== "file:") {
        throw new Error("ERR_INVALID_URL_SCHEME: The URL must be of scheme file");
    }
    if (!url.hostname().isEmpty()) {
        throw new Error("ERR_INVALID_FILE_URL_HOST: File URL host must be localhost or empty");
    }
    const path = url.pathname();
    if (path.contains("%2f") || path.contains("%2F")) {
        throw new Error("ERR_INVALID_FILE_URL_PATH: File URL path must not include encoded / characters");
    }
    return decodeComponent(path);
}

export function pathToFileURL(path: string): URL {
    const absolute = resolvePath(path);
    let out: uint8[] = [];
    for (const b of absolute.toBytes()) {
        if (
            b <= 0x20 ||
            b === 0x22 ||
            b === 0x23 ||
            b === 0x25 ||
            b === 0x3c ||
            b === 0x3e ||
            b === 0x3f ||
            (b >= 0x5b && b <= 0x5e) ||
            b === 0x60 ||
            b >= 0x7b
        ) {
            addEscape(out, b);
        } else {
            out.push(b);
        }
    }
    if (path.endsWith("/") && !absolute.endsWith("/")) {
        out.push(0x2f);
    }
    return new URL("file://" + textOfBytes(out));
}

export function parse(input: string): LegacyUrl {
    return parseLegacy(input, false);
}
export function parse(input: string, parseQueryString: boolean): LegacyUrl {
    return parseLegacy(input, parseQueryString);
}
export function format(url: LegacyUrl): string {
    return formatLegacy(url);
}
export function resolve(from: string, to: string): string {
    return resolveLegacy(from, to);
}
