import { drop } from "lang:classes";
import { log } from "./edge";
import { appendRow, createList, exchangeRow, replaceRow, rowAt, rowCount } from "./rows";

class Item {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
    @drop end(this: mut<Item>): void {
        log(this.n);
    }
}

function texts(): void {
    let rows = createList<string>();
    appendRow(rows, "first");
    for (let i: uint32 = 1; i <= 2; i += 1) {
        let fails: int32 = 0;
        try {
            exchangeRow(rows, i, "new");
        } catch (e) {
            if (e.message !== "Invalid list position") {
                throw move(e);
            }
            fails += 1;
        }
        try {
            replaceRow(rows, i, "other");
        } catch (e) {
            if (e.message !== "Invalid list position") {
                throw move(e);
            }
            fails += 1;
        }
        if (fails !== 2 || rowCount(rows) !== 1 || rowAt(rows, 0) !== "first") {
            throw new Error("changed text");
        }
    }
    if (exchangeRow(rows, 0, "next") !== "first") {
        throw new Error("wrong old text");
    }
    replaceRow(rows, 0, "last");
    if (rowAt(rows, 0) !== "last") {
        throw new Error("wrong new text");
    }
}

function items(): void {
    let rows = createList<Item>();
    appendRow(rows, new Item(1));
    for (let i: uint32 = 1; i <= 2; i += 1) {
        let fails: int32 = 0;
        try {
            exchangeRow(rows, i, new Item(i === 1 ? 2 : 4));
        } catch (e) {
            if (e.message !== "Invalid list position") {
                throw move(e);
            }
            fails += 1;
        }
        try {
            replaceRow(rows, i, new Item(i === 1 ? 3 : 5));
        } catch (e) {
            if (e.message !== "Invalid list position") {
                throw move(e);
            }
            fails += 1;
        }
        if (fails !== 2 || rowCount(rows) !== 1 || rowAt(rows, 0).n !== 1) {
            throw new Error("changed owner");
        }
    }
    replaceRow(rows, 0, new Item(6));
    if (rowAt(rows, 0).n !== 6) {
        throw new Error("wrong new owner");
    }
}

export function main(): void {
    texts();
    items();
}
