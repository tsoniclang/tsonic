const flag: boolean = other();
function other(): boolean { return true || flag; }
export function f(): boolean { return flag; }