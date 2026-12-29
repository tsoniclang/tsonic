

function inc(n:mut<int32>):void { n += 1; }
function clear(x:mut<int32|null>):void { x = null; }
function edit(x:mut<int32>):mut<int32> { return x; }
class Box { value:int32|null; constructor() { this.value=1; } apply(this:mut<Box>):void {if (this.value === null) return; let child: mut<int32> = edit(this.value);inc(child); clear(this.value);} }export function main(): void {}