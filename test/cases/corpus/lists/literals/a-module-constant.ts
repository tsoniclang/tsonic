const names: string[] = ["a", "b"];
export function run(i: uint32): boolean { return names[i] === "a" && names.len() === 2; }