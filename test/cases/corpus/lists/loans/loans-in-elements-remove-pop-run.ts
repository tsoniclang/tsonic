class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
export function run(text: string): string {
  const fixed: string = "z";
  let all: View[] = [new View(text), new View(fixed)];
  const first = all.remove(0);
  const last = all.pop();
  all.clear();
  if (last !== null && first.text === text && last.text === fixed) { return first.text.clone(); }
  return "none";
}