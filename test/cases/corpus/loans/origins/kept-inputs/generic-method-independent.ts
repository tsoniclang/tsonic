type Callback=()=>int32;
class Stack<T>{all:T[];constructor(){this.all=[];}push(this:mut<this>,f:owned<T>):void{this.all.push(move(f));}}
export function run():int32{let e=new Stack<Callback>();e.push(()=>7);return e.all[0]();}