@reference class File {
  get(): int32 { return 7; }
}
function consume(): File {
  const owner = new File();
  return (move)(owner);
}
export function run(): int32 {
  const file: File = consume();
  return file.get();
}