class Style implements Clone { n: int32; constructor(n: int32) { this.n = n; } }
export function run(): void { let xs: string[] = ["one"]; const style = new Style(1); let other = style.clone(); }