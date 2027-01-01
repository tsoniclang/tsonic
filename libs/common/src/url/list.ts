import { code as textCode, next, end, start } from "../text";
// Owns the changes of the list of a URLSearchParams.
import { URLSearchParamsEntry } from "./query";

export function removeName(list: mut<URLSearchParamsEntry[]>, name: string, value: string | null): void {
    let i: uint32 = 0;
    while (i < list.len()) {
        if (list[i].name === name && (value === null || list[i].value === value)) {
            list.remove(i);
        } else {
            i += 1;
        }
    }
}

// Gives the first entry of the name the value and removes the others. Without one, it appends.
export function setName(list: mut<URLSearchParamsEntry[]>, name: string, value: string): void {
    let found = false;
    let i: uint32 = 0;
    while (i < list.len()) {
        if (list[i].name !== name) {
            i += 1;
        } else if (!found) {
            list[i] = new URLSearchParamsEntry(name, value);
            found = true;
            i += 1;
        } else {
            list.remove(i);
        }
    }
    if (!found) {
        list.push(new URLSearchParamsEntry(name, value));
    }
}

// A surrogate pair sorts before BMP scalars above the surrogate range.
function key(code: uint32): uint32 {
    return code >= 0xe000 && code <= 0xffff ? code + 0x110000 : code;
}

function comesBefore(a: string, b: string): boolean {
    let left = a.start();
    let right = b.start();
    while (left.compare(a.end()) !== 0 && right.compare(b.end()) !== 0) {
        const first = a.textCode(left) ?? 0;
        const second = b.textCode(right) ?? 0;
        if (first !== second) {
            return key(first) < key(second);
        }
        left = a.next(left) ?? a.end();
        right = b.next(right) ?? b.end();
    }
    return left.compare(a.end()) === 0 && right.compare(b.end()) !== 0;
}

// By name, in UTF-16 order. Entries of one name keep their order.
export function sortByName(list: mut<URLSearchParamsEntry[]>): void {
    for (let i: uint32 = 1; i < list.len(); i += 1) {
        let j = i;
        while (j > 0 && comesBefore(list[j].name, list[j - 1].name)) {
            list.swap(j, j - 1);
            j -= 1;
        }
    }
}
