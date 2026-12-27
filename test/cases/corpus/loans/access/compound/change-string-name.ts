function change(q:mut<string>):string{q="ab";return "ab";}
export function run():string{let x:string="ab";x+=change(x);return x;}