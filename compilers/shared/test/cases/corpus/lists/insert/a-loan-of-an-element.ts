function see(s: string): void {}
export function run(): void { let l: string[] = ["a"]; const f: borrow<string> = l[0]; l.insert(0, "b"); see(f); }