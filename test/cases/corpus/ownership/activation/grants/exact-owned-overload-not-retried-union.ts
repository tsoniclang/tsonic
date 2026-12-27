class Token {}
function choose(value:owned<Token>):int32{return 11;}
function choose(value:Token|null):int32{return 22;}
export function run():int32{let token=new Token();return choose(move(token));}