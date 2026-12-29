

function inc(n:mut<int32>):void { n += 1; }
function clear(x:mut<int32|null>):void { x = null; }
function edit(x:mut<int32>):mut<int32> { return x; }
class Box { value:int32|null; constructor() { this.value=1; } apply(this:mut<Box>):void {inc(this.value);} }export function main(): void {}