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
#[path = "storage/place.rs"]
pub mod place;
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
pub use space::{Borrowed, Empty, Fields, Fixed, Space};
pub use text::{Text, join, template};

#[path = "storage/guard.rs"]
mod guard;
pub use guard::{Native, native, native_future};

#[path = "text/needle.rs"]
mod needle;
#[path = "text/position.rs"]
pub mod position;
#[path = "text/words.rs"]
pub mod words;
#[path = "text/split.rs"]
pub mod split;
pub use position::Position;

#[path = "collections/map.rs"]
pub mod map;
#[path = "text/unicode.rs"]
mod unicode;

#[path = "numbers/number_text.rs"]
pub mod number_text;

#[path = "sharing/releases.rs"]
mod releases;
pub use releases::{Owned, Release, ReleaseWith, TryRelease, TryReleaseWith, remember};
#[path = "sharing/count.rs"]
pub mod count;
#[path = "sharing/shared.rs"]
pub mod shared;
#[path = "sharing/atomic.rs"]
pub mod atomic;
#[path = "sharing/mutex.rs"]
pub mod mutex;
#[path = "sharing/scope.rs"]
pub mod scope;

#[path = "storage/function.rs"]
pub mod function;

#[path = "async/events.rs"]
pub mod events;
#[path = "async/poller.rs"]
mod poller;
#[path = "async/pool.rs"]
mod pool;
#[path = "async/times.rs"]
mod times;
#[path = "async/wait.rs"]
pub mod wait;
#[path = "async/turns.rs"]
mod turns;
#[path = "async/sequence.rs"]
pub mod sequence;
#[path = "async/inbox.rs"]
mod inbox;
#[path = "async/task.rs"]
pub mod task;
#[path = "text/pattern_steps.rs"]
mod pattern_steps;
#[path = "text/pattern_search.rs"]
mod pattern_search;
#[path = "text/pattern.rs"]
pub mod pattern;
#[path = "text/pattern_matches.rs"]
pub mod pattern_matches;
#[cfg(test)]
#[path = "text/pattern_create.rs"]
mod pattern_create;

#[path = "sharing/block.rs"]
mod block;
pub use block::Block;
#[path = "sharing/steps.rs"]
mod steps;
pub use steps::{Step, Steps, release_steps, release_steps_with};

#[path = "storage/unknown.rs"]
pub mod unknown;
pub use unknown::Unknown;
