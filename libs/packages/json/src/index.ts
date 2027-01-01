import { scan } from "./reader";
import { Writer } from "./writer";
import { decode, emit } from "./generate";

export function parse<T>(source: string): T {
    const d = scan(source);
    let cursor = d.root();
    return decode<T>(d, cursor);
}

export function stringify<T>(value: T): string {
    return stringify<T>(value, 0);
}
export function stringify<T>(value: T, indent: uint32): string {
    let w = new Writer(indent);
    emit<T>(w, value);
    const { out } = move(w);
    return move(out).finish();
}
