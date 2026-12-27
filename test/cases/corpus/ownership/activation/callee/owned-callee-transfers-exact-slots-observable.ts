class Token{value:int32;constructor(value:int32){this.value=value;}}
function transfer(item:owned<Token>):Token{
 const first=move(item);
 item=move(first);
 return move(item);
}
export function run(x:int32):int32{
 let token:Token=new Token(x);
 let out:Token=transfer(move(token));
 return out.value;
}