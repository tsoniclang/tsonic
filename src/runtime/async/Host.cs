using System;
using System.Threading.Tasks;

namespace Tsonic.Runtime;

internal static class Host
{
    public static void Run(Func<Task> entry) => Loop.Run(() => Loop.Current.Join(entry()));
}
