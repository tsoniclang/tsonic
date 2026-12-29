import { attr, packed, align } from "lang:attributes";
import { Plain } from "lang:capabilities";

attr(packed(1));
export class Header implements Plain {
    tag: uint8;
    length: uint32;
    constructor(tag: uint8, length: uint32) {
        this.tag = tag;
        this.length = length;
    }
}

attr(packed(2));
export class Pair implements Plain {
    marker: uint8;
    count: uint32;
    constructor(n: uint32) {
        this.marker = 5;
        this.count = n;
    }
}

attr(packed(1), align(4));
export class Aligned implements Plain {
    tag: uint8;
    value: uint32;
    constructor(n: uint32) {
        this.tag = 2;
        this.value = n;
    }
}

attr(packed(1));
export class Envelope implements Plain {
    marker: uint8;
    header: Header;
    tail: uint16;
    constructor(n: uint32) {
        this.marker = 7;
        this.header = new Header(3, n);
        this.tail = 1025;
    }
}
