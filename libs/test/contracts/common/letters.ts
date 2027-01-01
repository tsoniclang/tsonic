import {
    after,
    end,
    join,
    start,
    contains,
    endsWith,
    find,
    findLast,
    replaceAll,
    split,
    startsWith,
} from "common:text";
import { Letters } from "./text/letters";

function characters(): void {
    const letters = new Letters();
    if (letters.upper("aßﬃ😀𐐨") !== "ASSFFI😀𐐀") {
        throw new Error("upper");
    }
    if (letters.lower("İΣ😀𐐀") !== "i\u0307ς😀𐐨") {
        throw new Error("lower");
    }
    if (letters.lower("Σ ΟΣ ΣΣΣ") !== "σ ος σσς") {
        throw new Error("final");
    }
    if (letters.lower("A\u0301Σ\u0301A A\u0301Σ\u0301") !== "a\u0301σ\u0301a a\u0301ς\u0301") {
        throw new Error("context");
    }
    if (letters.upper("e\u0301") !== "E\u0301" || letters.lower("") !== "") {
        throw new Error("unchanged");
    }
}

function searches(): boolean {
    const text = "a😀a😀a";
    const middle = text.after(text.start(), "a😀");
    if (middle === null) {
        throw new Error("after");
    }
    if ((findLast(text, "a😀a") ?? text.start()).compare(middle) !== 0) {
        throw new Error("overlap");
    }
    if ((find(text, "a😀a", middle) ?? text.start()).compare(middle) !== 0) {
        throw new Error("inclusive");
    }
    if (
        (find(text, "", middle) ?? text.start()).compare(middle) !== 0 ||
        (findLast(text, "") ?? text.start()).compare(text.end()) !== 0
    ) {
        throw new Error("empty hit");
    }
    if (!endsWith(text, "😀a") || !startsWith(text, "a😀") || startsWith("a", "aa")) {
        throw new Error("edges");
    }
    if (contains("é", "e\u0301") || !contains("aaaab", "aaab")) {
        throw new Error("prefixes");
    }
    if (split(",a,,", ",").join(":") !== ":a::" || split("a", "aa").len() !== 1) {
        throw new Error("split");
    }
    if (replaceAll("aaaaa", "aa", "$&") !== "$&$&a") {
        throw new Error("non-overlap");
    }
    return true;
}

const checked = comptime(searches());

export function main(): void {
    characters();
    if (!checked || !searches()) {
        throw new Error("search");
    }
    let foreign = false;
    try {
        find("a", "", "bb".end());
    } catch {
        foreign = true;
    }
    if (!foreign) {
        throw new Error("invalid start for empty search");
    }
    let failed = false;
    try {
        replaceAll("x", "", "y");
    } catch (e) {
        failed = e.message === "The separator is empty";
    }
    if (!failed) {
        throw new Error("empty separator");
    }
}
