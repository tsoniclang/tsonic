import { builder, appendScalar, finish } from "common:text/builder";

function build(): void {
    let out = builder();
    appendScalar(out, 0);
    appendScalar(out, 0x1f600);
    let rejected: uint32 = 0;
    try { appendScalar(out, 0xd800); } catch { rejected += 1; }
    try { appendScalar(out, 0xdfff); } catch { rejected += 1; }
    try { appendScalar(out, 0x110000); } catch { rejected += 1; }
    if (rejected !== 3) throw new Error("non-scalar");
    appendScalar(out, 0x10ffff);
    if (finish(move(out)) !== "\x00😀\u{10ffff}") throw new Error("builder changed on failure");
    if (!finish(builder()).isEmpty) throw new Error("empty builder");
}

function positions(text: string, foreign: string): void {
    const face = text.start.next() ?? text.end;
    const tail = face.next() ?? text.end;
    if (text.start.code !== 0 || face.code !== 0x1f600 || tail.code !== 97) throw new Error("step");
    if (text.end.code !== null || text.end.next() !== null) throw new Error("end");
    if (text.slice(face, tail) !== "😀" || !text.slice(tail, tail).isEmpty) throw new Error("part");
    let failures: uint32 = 0;
    try { text.slice(tail, face); } catch { failures += 1; }
    try { text.slice(foreign.start, tail); } catch { failures += 1; }
    if (failures !== 2) throw new Error("position provenance or order");
}

export function main(): void {
    build();
    positions("\x00😀a", "another");
}
