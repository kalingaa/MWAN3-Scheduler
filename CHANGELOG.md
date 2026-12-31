# Changelog

## Unreleased

### Added

- Simulation-only LuCI scheduler with ordered MWAN3 discovery, protected fallback rules, weekday periods, overlapping and overnight windows, and next changes in router time.
- Separate UCI storage and read-only router clock RPC.
- Native APK packaging, unit tests and browser checks.

### Fixed

- Render user-supplied table values as text and keep the editor available when the clock RPC fails.

### Pending validation

- Install, persist, reboot, upgrade and remove both packages on a disposable OpenWrt 25.12 system. No production routing enforcement is included.
