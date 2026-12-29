function change(q:mut<string>):string{q="ab";return "ab";}
export function run():string{let a:string[]=["ab"];a[0]+=change(a[0]);return a[0];}