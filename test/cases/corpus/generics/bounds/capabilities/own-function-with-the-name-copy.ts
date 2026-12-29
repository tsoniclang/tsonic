class Token{id:int32;constructor(id:int32){this.id=id;}}
function clone(input:Token):Token{return new Token(input.id+10);}
export function run():int32{const first=new Token(1);return clone(first).id;}