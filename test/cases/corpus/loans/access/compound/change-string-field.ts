function change(q:mut<string>):string{q="ab";return "ab";}
class Box{x:string;constructor(){this.x="ab";}}
export function run():string{let box=new Box();box.x+=change(box.x);return box.x;}