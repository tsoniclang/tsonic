// Temporaries that are lent in one arm of a choice, while the loan is used behind it.
import { endsWith, join, split } from "common:text";
import { print } from "./console.js";

class Named {
    readonly path: string;
    readonly words: string[];
    constructor(path: string) {
        this.path = path;
        this.words = [path, "x"];
    }
}

function inside(path: string): string {
    const name = path.split(".mojo")[0];
    return (name.endsWith("/__init__") ? name.split("/__init__")[0] : name).split("/").join(".");
}

function deep(name: string, one: boolean, two: boolean): string {
    return (one ? (two ? new Named(name + "!").words[0] : name.split("b")[1]) : new Named(name).path)
        .split("a")
        .join("-");
}

function long(words: string[], when: boolean): uint32 {
    let count: uint32 = 0;
    for (const word of words) {
        count += (when ? word.split("a") : words).slice(1).len();
    }
    return count;
}

async function text(name: string): Task<string> {
    return name + "/later";
}

async function waits(name: string, when: boolean): Task<string> {
    return (when ? name.split("/")[0] : name).split("e").join(await text(name));
}

export async function main(): Task<void> {
    print(`${inside("fs/__init__.mojo")} ${inside("a/b.mojo")}`);
    print(`${deep("abab", true, true)} ${deep("abab", true, false)} ${deep("abab", false, true)}`);
    print(`${long(["abab", "b", "aa"], true)} ${long(["abab", "b", "aa"], false)}`);
    print(`${await waits("else/x", true)} ${await waits("else/x", false)}`);
}
