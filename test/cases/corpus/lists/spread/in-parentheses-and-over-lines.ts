function show(a: Slice<int32>): string { let s = ""; for (const x of a) { s = `${s}${x},`; } return s; }
export function run(): string { const a: int32[] = [1]; const l = ([
  ...(a),
  ...a,
]); return show(l); }