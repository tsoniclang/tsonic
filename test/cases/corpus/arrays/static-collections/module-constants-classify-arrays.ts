function classify(value:int32[1]|boolean[1]):boolean{return is<int32[1]>(value);}function classifyExtent(value:int32[1]|int32[2]):boolean{return is<int32[1]>(value);}const flagged:boolean=classify([false]);const numbered:boolean=classify([7]);const pair:boolean=classifyExtent([2,3]);const single:boolean=classifyExtent([4]);export function main(): void {}
export function readFlagged():boolean{return flagged;}
export function readNumbered():boolean{return numbered;}
export function readPair():boolean{return pair;}
export function readSingle():boolean{return single;}