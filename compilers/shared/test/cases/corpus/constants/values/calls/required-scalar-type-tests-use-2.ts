const out=comptime(is<int8|boolean>(int8(5)));export function main(): void {}
export function readOut():boolean{return out;}