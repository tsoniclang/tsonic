function change(q:mut<string>):string{q="ab";return "ab";}
export function run():string{let x:string="ab";let f=():void=>{x+=change(x);};f();return x;}