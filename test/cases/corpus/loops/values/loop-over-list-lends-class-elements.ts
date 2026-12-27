class Name { text: string; constructor(text: string) { this.text = text; } }
export function run(n: int32): string {
  let names: Name[] = [];
  names.add(new Name("a"));
  names.add(new Name("b"));
  for (const name of names) {
    const same: borrow<Name> = name;
    if (n === 0 && same.text === "a") return copy(same.text);
    if (n > 0 && same.text === "b") return copy(same.text);
  }
  return "";
}