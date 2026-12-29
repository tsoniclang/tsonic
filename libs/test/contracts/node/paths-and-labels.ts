import { toBytes } from "common:text";
import { reduced } from "./path/lexical";
import { legacyLabel } from "./util/labels";
import { normalizeEncoding } from "./buffer/encoding";

function checks(): boolean {
    if (reduced("", true, false, false) !== "") {
        throw new Error("empty");
    }
    if (reduced("/../", false, true, true) !== "/") {
        throw new Error("root");
    }
    if (reduced("//é/../海/😀//", false, true, true) !== "/海/😀/") {
        throw new Error("unicode");
    }
    if (reduced("a/./../", true, false, true) !== "") {
        throw new Error("empty relative");
    }
    if (reduced("../../a/../..", true, false, false) !== "../../..") {
        throw new Error("parent");
    }
    if (reduced("../a/../../b", false, false, false) !== "b") {
        throw new Error("clip");
    }
    if (legacyLabel(" CSIBM866 ") !== "ibm866") {
        throw new Error("encoding alias");
    }
    if (legacyLabel("windows-31j") !== "shift_jis") {
        throw new Error("legacy encoding");
    }
    if (normalizeEncoding("UTF-8") !== "utf8") {
        throw new Error("UTF-8");
    }
    if (normalizeEncoding("BinARY") !== "latin1") {
        throw new Error("binary");
    }
    if ("aü😀".toBytes().len() !== 7) {
        throw new Error("UTF-8 bytes");
    }
    try {
        legacyLabel("wrong");
    } catch (e) {
        if (e.message !== 'ERR_ENCODING_NOT_SUPPORTED: The "wrong" encoding is not supported') {
            throw move(e);
        }
        return true;
    }
    throw new Error("unknown label accepted");
}

const verified = comptime(checks());

export function main(): void {
    if (!verified || !checks()) {
        throw new Error("failed");
    }
}
