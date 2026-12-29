#![deny(unsafe_op_in_unsafe_fn)]

pub mod allocation;
pub mod clock;
pub mod diagnostics;
pub mod hash;
pub mod interop;
pub mod io;
pub mod r#loop;
pub mod native;
pub mod pointers;
pub mod text;
pub mod threads;
pub mod descriptor;
pub mod word_ops;

pub use native::{Previous, install, restore};
