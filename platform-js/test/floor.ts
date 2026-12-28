function pair(values: Slice<uint32>): void {
    if (values.count !== 2 || values[0] !== "😀".code || values[1] !== "B".code) throw new Error("view");
}

export function main(): void {
    const text = "A😀B";
    let scalars: uint32[] = [];
    let at = text.start;
    while (true) {
        const code = at.code;
        if (code === null) break;
        scalars.add(code);
        const after = at.next();
        if (after === null) throw new Error("step");
        at = after;
    }
    if (at !== text.end || at.next() !== null || scalars.count !== 3) throw new Error("end");
    pair(scalars.slice(1));
    const first = text.start.next() ?? text.start;
    const last = text.end.previous() ?? text.end;
    const same = "A" + "😀B";
    if (same.slice(first, last) !== "😀" || "é" === "e\u0301") throw new Error("part");
    let keys = new Map<string, uint32>();
    keys.set(text, 7);
    if ((keys.get(same) ?? 0) !== 7 || keys.has("A😀")) throw new Error("key equality");
    let failed = false;
    try { same.slice(first, "other".end); } catch { failed = true; }
    if (!failed) throw new Error("foreign position");
}
