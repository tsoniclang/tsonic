class Shell implements ImplicitlyCopyable {
  private readonly part: Part|null;
  value: int32;
  constructor(part: Part|null, value: int32) {
    this.part = part;
    this.value = value;
  }
  get(): int32 {
    const part = this.part; if (part === null) return -1; return part.value + this.value;
  }
}
class Part implements ImplicitlyCopyable {
  value: int32;
  constructor(value: int32) { this.value = value; }
}
class Marker<T> implements ImplicitlyCopyable {
  tag: int32;
  constructor(tag: int32) { this.tag = tag; }
}
@reference class File {}
function pass(m: Marker<File>): Marker<File> {
  return copy(m);
}
function duplicate(s: Shell): Shell {
  return copy(s);
}
export function run(n: int32): int32 {
  if (n > 0) {
    let shell = new Shell(new Part(n), n);
    let other = duplicate(shell);
    shell.value = n + 100;
    return other.get();
  }
  let marker = new Marker<File>(20 - n);
  let copied = pass(marker);
  marker.tag = 999;
  return copied.tag;
}