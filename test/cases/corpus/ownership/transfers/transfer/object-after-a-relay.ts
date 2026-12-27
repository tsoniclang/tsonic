class Ticket{id:int32;constructor(id:int32){this.id=id;}}
function relay<T>(value:owned<T>):T{return move(value);}
export function run():int32{const item=new Ticket(7);return relay<Ticket>(new Ticket(3)).id*10+relay<Ticket>(move(item)).id;}