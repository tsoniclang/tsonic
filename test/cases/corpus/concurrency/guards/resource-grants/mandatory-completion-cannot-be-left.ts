

    class Ticket { @finish end(this:owned<Ticket>):void {} }
    function create():void { new Shared<Ticket>(new Ticket()); }export function main(): void {}