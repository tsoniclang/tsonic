const a=outer<boolean>();const b=outer<int32>();const c=outer<boolean>();function outer<T>():boolean{return comptime(inner<T>());}function inner<U>():boolean{return comptime(is<U>(1));}export function main(): void {}
export function readA():boolean{return a;}
export function readB():boolean{return b;}
export function readC():boolean{return c;}