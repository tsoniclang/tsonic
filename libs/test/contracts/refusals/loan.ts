import { Header } from "./headers";

function lengthField(h: Header): borrow<uint32, h> { return h.length; }

export function main(): void {
    const header = new Header(2, 300);
    if (lengthField(header) !== 300) throw new Error("length");
}
