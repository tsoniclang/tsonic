using System;
using System.Threading.Tasks;

namespace Tsonic.Generated;

public static class Host
{
    public static void Run(Func<Task> entry) => Loop.Run(() => Loop.Current.Join(entry()));
}
