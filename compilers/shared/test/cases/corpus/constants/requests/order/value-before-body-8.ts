class K { go(): int32 { if (flag) return 5; } }
const flag = ready();
function ready(): boolean { return true; }
const out = new K().go();
export function f(): int32 { return out; }