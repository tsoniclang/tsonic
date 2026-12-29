class Label<T> {
  value: int32;
  tag: T;
  constructor(value: int32, tag: owned<T>) {
    this.value = value;
    this.tag = move(tag);
  }
}
function read(x: Label<string>): string { return x.tag.clone(); }
export function run(tag: string): string {
  return read(new Label<string>(7, tag.clone()));
}