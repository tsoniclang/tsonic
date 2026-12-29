

function inc(n:mut<int32>):void { n += 1; }
function clear(x:mut<int32|null>):void { x = null; }
function edit(x:mut<int32>):mut<int32> { return x; }
function apply(a:mut<(int32|null)[2]>):void {inc(a[0]);}export function main(): void {}