# Changelog

## Unreleased

## [0.3.1](https://github.com/kalingaa/MWAN3-Scheduler/releases/tag/v0.3.1) — 2027-01-01

### Fixed

- LuCI rule previews and runtime reports now use Active, Inactive and Unmanaged. WAN labels, RPC values, logs and routing behaviour are unchanged. Upgrade both packages together. No schedule migration is needed.

## [0.3.0](https://github.com/kalingaa/MWAN3-Scheduler/releases/tag/v0.3.0) — 2027-01-01

First public release. Both unsigned OpenWrt packages use version 0.3.0-r1.

### Added

- Opt-in WAN connected hours, independent controls, netifd status and a check for another online WAN before disconnecting.
- Live scheduling for selected IPv4 source rules, expiring exceptions and LuCI runtime reports.
- LuCI preview with ordered MWAN3 discovery, protected fallback rules, weekday periods, overlapping and overnight windows, and next changes in router time.
- Separate UCI storage and read-only router clock RPC.
- Native APK packaging, unit tests and browser checks.

### Fixed

- Accept midnight as 00:00 regardless of the browser’s AM/PM preference.

- Render user-supplied table values as text and keep the editor available when the clock RPC fails.

### Validation

- Verified the upgrade from 0.2.0-r1, scheduled disconnection and reconnection in QEMU, and live rule skipping and WAN activation on a BPI-R4 running OpenWrt 25.12.7. See [test coverage and limitations](docs/testing.md).
