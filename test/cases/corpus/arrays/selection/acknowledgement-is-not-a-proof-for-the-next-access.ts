function compare(values:int32[],i:uint32):boolean{return unsafe(()=>values[i])===values[i];}
export function run(): boolean { const list: int32[] = [1, 3]; return compare(list, 1); }