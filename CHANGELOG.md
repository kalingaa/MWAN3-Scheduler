# Changelog

## Unreleased

### Added

- 0.3.0 adds opt-in WAN connected hours, independent controls, netifd status and a check for another online WAN before disconnecting.

- Experimental 0.2.0 live scheduling for opt-in IPv4 source rules, expiring exceptions and LuCI runtime reports.

- Simulation-only LuCI scheduler with ordered MWAN3 discovery, protected fallback rules, weekday periods, overlapping and overnight windows, and next changes in router time.
- Separate UCI storage and read-only router clock RPC.
- Native APK packaging, unit tests and browser checks.

### Fixed

- Accept midnight as 00:00 regardless of the browser’s AM/PM preference.

- Render user-supplied table values as text and keep the editor available when the clock RPC fails.

### Validation

- Verified installation, real LuCI edits, read-only ACLs, persistence across a guest restart and removal on OpenWrt 25.12.7 x86-64. See [lab notes](docs/testing.md) for the initial warm restart timeout and follow-up checks. Upgrade testing awaits a subsequent release. No production routing enforcement is included.
