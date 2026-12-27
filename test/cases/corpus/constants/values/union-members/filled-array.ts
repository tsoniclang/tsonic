const filled: int32[2] | null = new int32[2]();
const present: boolean = filled !== null;
export function run(): boolean { return present; }