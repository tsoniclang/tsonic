class Style implements Copyable { n: int32; constructor(n: int32) { this.n = n; } }
export function run(): void { let xs: string[] = ["one"]; const style = new Style(1); let other = copy(style); }