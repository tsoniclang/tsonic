class Style implements Clone { n: int32; constructor(n: int32) { this.n = n; } }
interface Sink { put(x: owned<Style>): void; }
export function run(s: Sink): void { const a = new Style(1); s.put(a.clone()); }