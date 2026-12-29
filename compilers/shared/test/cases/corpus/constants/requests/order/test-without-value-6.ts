const flag: boolean = other();
function other(): boolean { if (true) return true; return flag; }
export function f(): boolean { return flag; }