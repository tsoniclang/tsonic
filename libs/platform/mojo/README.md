# @tsonic/platform-mojo

This package supplies the Mojo implementations of the platform
operations used by Tsonic’s common library and compiler. It connects
them to Mojo’s standard library and the Tsonic host service.

The compiler resolves internal `platform:` imports for the Mojo target.
Application code uses the public library modules. See [LLD.md](design/LLD.md)
for the contracts of the platform operations.

Applications use [`common:threads`](../../common/README.md#running-work-on-another-thread). The writer uses the Mojo runtime’s common pthread entry for each dedicated start. A pooled job runs on the executor worker pool.
