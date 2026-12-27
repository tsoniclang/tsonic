const result:uint32=comptime(square(8));function square(value:uint32):uint32{return value * value;}export function main(): void {}
export function readResult():uint32{return result;}