class Token implements Copyable { value:int32; constructor(value:int32){this.value=value;} }
function finish(item:owned<Token>):int32{return item.value;}
export function run(input:int32):int32{let item=new Token(input);const a=finish(new Token(1));const b=finish(copy(item));const c=finish(move(item));return a*100+b*10+c;}