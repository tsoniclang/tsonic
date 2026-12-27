type S = { size: uint8, name: string };
export function run(): uint32 { const s: S = { size: 1, name: "a" }; const t: S = { ...s, size: 200 }; return uint32(t.size); }