class W { out: string; constructor() { this.out = "a"; }
  put(this: mut<this>, p: string): void { this.out = this.out + p; this.out += "."; } }
type P = { s: string, k: int32 };
type R = { r: int32 };
function part(fail: boolean): string { if (fail) { throw new Error("no"); } return "y"; }
function read(v: string): string { return v === "ab" ? "2" : "1"; }
function change(v: mut<string>): string { v = "z"; return "c"; }
function g(s: mut<string>, p: string): void { s = s + p; s += p; }
function o(s: mut<string | null>): void { if (s !== null) { s = s + "7"; } }
function v(p: mut<P | R>): void { if (is<P>(p)) { p.s = p.s + "k"; p.s += `${p.k}`; } }
function many(c: boolean, fail: boolean, n: int32): string {
    let s = "a"; let t = "t";
    try {
        s = s + "b";
        const old = s;
        s = s + read(s);
        s += part(false) + "!";
        s = `${s}${n}/${true}`;
        s = c ? s + `q${n}` : "";
        s = c ? (fail ? "f" : s + old) : s + "n";
        s = (c ? s : t) + "w";
        t = s + "t";
        s = s + s;
        s = "x" + s;
        s = s + change(s);
        s = s + part(fail);
        s = s + "end";
    } catch (e) {}
    return s + "|" + t;
}
export function run(): string {
    let w = new W(); w.put("p"); let s = ""; g(s, "g"); let z: string | null = "z"; o(z);
    let p: P | R = { s: "s", k: 5 }; v(p); let a = ["0", "1"]; a[1] += "e"; a[0] = a[0] + "f";
    return w.out + s + (z ?? "-") + (is<P>(p) ? p.s : "") + a[0] + a[1] + " " + many(true, false, 3) + " " + many(true, true, -4) + " " + many(false, false, 5);
}
