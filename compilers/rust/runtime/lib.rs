#![deny(unsafe_op_in_unsafe_fn)]

pub mod fault;
#[path = "collections/list.rs"]
pub mod list;
#[path = "collections/slice.rs"]
pub mod slice;
#[path = "numbers/number.rs"]
pub mod number;
#[path = "numbers/small.rs"]
mod small;
#[cfg(test)]
#[path = "storage/place.rs"]
mod place;
#[path = "storage/machine.rs"]
pub mod machine;
#[path = "storage/space.rs"]
mod space;
#[path = "async/start.rs"]
pub mod start;
#[path = "text/text.rs"]
mod text;

pub use fault::Failure;
pub use small::{BF16, F16};
pub use space::{Borrowed, Empty};
pub use text::{join, template};

#[path = "storage/guard.rs"]
mod guard;
pub use guard::{native, native_future};
#[path = "storage/native.rs"]
mod foreign;
pub use foreign::Native;

#[path = "text/needle.rs"]
mod needle;
#[path = "text/position.rs"]
pub mod position;
#[path = "text/words.rs"]
pub mod words;
#[path = "text/split.rs"]
pub mod split;
pub use position::Position;

#[path = "numbers/number_text.rs"]
pub mod number_text;

#[path = "sharing/releases.rs"]
mod releases;
pub use releases::{Context, Owned, OwnedWith, Release, ReleaseWith, TryRelease, TryReleaseWith, remember};
#[path = "sharing/atomic.rs"]
pub mod atomic;
#[path = "sharing/scope.rs"]
pub mod scope;

#[path = "storage/function.rs"]
pub mod function;

#[path = "async/sequence.rs"]
pub mod sequence;
#[path = "async/task.rs"]
pub mod task;

#[path = "sharing/block.rs"]
mod block;
pub use block::Block;
#[path = "sharing/steps.rs"]
mod steps;
pub use steps::{Step, Steps, Work, release_steps, release_steps_with};

#[path = "storage/unknown.rs"]
pub mod unknown;
pub use unknown::Unknown;
