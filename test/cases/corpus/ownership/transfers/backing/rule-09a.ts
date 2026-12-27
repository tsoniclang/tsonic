class Style implements Copyable { n: int32; constructor(n: int32) { this.n = n; } }
function take(s: owned<Style>): void {}
export function run(): void { const settings = new Style(2); take(copy(settings)); }