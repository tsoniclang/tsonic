class Token { value:int32; constructor(value:int32){this.value=value;} }
class Holder { item:Token; constructor(item:owned<Token>){this.item=move(item);} }
export function run(input:int32):int32{let token=new Token(input);let holder=new Holder(move(token));return holder.item.value;}