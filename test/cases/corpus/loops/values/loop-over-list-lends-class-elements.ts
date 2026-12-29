class Name { text: string; constructor(text: string) { this.text = text; } }
export function run(n: int32): string {
  let names: Name[] = [];
  names.push(new Name("a"));
  names.push(new Name("b"));
  for (const name of names) {
    const same: borrow<Name> = name;
    if (n === 0 && same.text === "a") return same.text.clone();
    if (n > 0 && same.text === "b") return same.text.clone();
  }
  return "";
}