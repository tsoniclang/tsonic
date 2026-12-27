function change(q:mut<string>):string{q="ab";return "ab";}
export function run():string{let x:string="ab";let p:mut<string>=x;p+=change(p);return p;}