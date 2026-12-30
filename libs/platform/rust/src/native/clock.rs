use std::sync::LazyLock;
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use tsonic_runtime::{Failure, Text};

static ORIGIN: LazyLock<Instant> = LazyLock::new(Instant::now);

fn checked(nanos: i128) -> Result<i64, Failure> {
    i64::try_from(nanos).map_err(|_| Failure::new(
        Text::literal("EOVERFLOW: Clock reading exceeds the nanosecond range"), "now",
    ))
}

fn wall(sample: SystemTime) -> Result<i64, Failure> {
    // A Duration contains at most u64 seconds. Its magnitude in nanoseconds fits in i128.
    checked(match sample.duration_since(UNIX_EPOCH) {
        Ok(after) => after.as_nanos() as i128,
        Err(before) => -(before.duration().as_nanos() as i128),
    })
}

pub fn now(real: bool) -> Result<i64, Failure> {
    if real { wall(SystemTime::now()) } else { checked(ORIGIN.elapsed().as_nanos() as i128) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[test]
    fn signed_nanos_include_both_ends_and_the_fraction_before_epoch() {
        assert_eq!(wall(UNIX_EPOCH - Duration::from_nanos(1)).unwrap(), -1);
        assert_eq!(wall(UNIX_EPOCH).unwrap(), 0);
        assert_eq!(wall(UNIX_EPOCH + Duration::from_nanos(1)).unwrap(), 1);
        for limit in [i64::MIN, i64::MAX] {
            assert_eq!(checked(i128::from(limit)).unwrap(), limit);
            assert!(checked(i128::from(limit) + i128::from(limit.signum())).is_err());
        }
    }

    #[test]
    fn elapsed_time_has_one_origin_across_threads() {
        let before = now(false).unwrap();
        let between = std::thread::spawn(|| now(false).unwrap()).join().unwrap();
        assert!(before <= between && between <= now(false).unwrap());
    }
}
