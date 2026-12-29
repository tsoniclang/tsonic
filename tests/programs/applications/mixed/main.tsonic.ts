// Values with a hook that a closure owns beside a type which can contain itself, and the same values in a list, a map and a union.
// Owners that get their value inside of a `try` with a finalizer, and end behind it.
import { Map } from "common:collections";
import { type Match } from "common:pattern";
import { replaceAll } from "common:text";
import { drop, reference } from "lang:classes";
import { print } from "./console.js";

class Mark {
    name: string;
    constructor(name: string) {
        this.name = name;
    }
    @drop end(this: mut<Mark>): void {
        print(`end of ${this.name}`);
    }
}
@reference
class Link {
    next: Link | null;
    constructor() {
        this.next = null;
    }
}
class Empty {}

function read(link: Link, mark: Mark): string {
    return link.next === null ? mark.name : "";
}

function captured(): void {
    const list: Mark[] = [new Mark("a"), new Mark("b")];
    const some: Mark | null = new Mark("c");
    let map = new Map<string, Mark>();
    map.set("d", new Mark("d"));
    const link = new Link();
    const mark = new Mark("e");
    const name = move((): string => read(link, mark));
    print(`${name()} ${list[1].name} ${some === null ? "" : some.name} ${map.len()}`);
}

function plain(): int32 {
    let mark: Mark;
    try {
        mark = new Mark("plain");
        return 1;
    } finally {
        print("cleanup");
    }
}

function nested(way: int32): int32 {
    let mark: Mark;
    try {
        if (way < 2) {
            try {
                if (way === 0) {
                    mark = new Mark("first");
                    return 1;
                }
                mark = new Mark("second");
                return 2;
            } finally {
                print("inner");
            }
        }
        mark = new Mark("third");
        if (way === 3) {
            throw new Error("thrown");
        }
        return 3;
    } finally {
        print("outer");
    }
}

function rounds(): void {
    let index = 0;
    while (index < 3) {
        let mark: Mark;
        try {
            index += 1;
            mark = new Mark(`round ${index}`);
            if (index === 1) {
                continue;
            }
            if (index === 2) {
                break;
            }
        } finally {
            print("round");
        }
    }
}

function up(found: Match): string {
    return `<${found.text()}>`;
}

export function main(): void {
    new Empty();
    captured();
    print(`${plain()}`);
    for (const way of [0, 1, 2, 3]) {
        try {
            print(`${nested(way)}`);
        } catch (error) {
            print(error.message);
        }
    }
    rounds();
    print("banana".replaceAll(/an/, up));
}
