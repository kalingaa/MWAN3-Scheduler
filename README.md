# MWAN3 Scheduler

OpenWrt 25.12 • LuCI • GPL-3.0-only

**0.2.0 is an experimental build.** Schedules default to preview. Only explicitly listed rules can affect new traffic. Do not rely on the preview for access control or metered links.

[Development and releases](CONTRIBUTING.md) · [Change history](CHANGELOG.md) · [Testing and architecture](docs/testing.md) · [License](LICENSE)

## Try a schedule

Open **Network → MultiWAN Manager → Scheduler** with an administrator account.
Rules appear in MWAN3 order. Edit a named rule, select weekdays and enter 09:00 to 17:00. Choose **Use schedule**, then **Save & Apply**. LuCI applies all pending changes, so check for unrelated edits first.

- Eligible means the rule would participate in normal matching. Skip means evaluation would continue with the next rule. Unchanged rules keep their ordinary behavior.
- Start is inclusive and end exclusive. A Friday 22:00–06:00 window ends on Saturday. Overlapping windows combine. Equal endpoints are invalid.
- The clock comes from the router, refreshed every 15 seconds. Next change shows the next weekly wall-clock boundary, without predicting DST adjustments.
- Untick a schedule to retain its periods. Turning off the master switch restores ordinary matching for all live rows. Anonymous and catch-all rules are protected.
- Schedules use rule names. Renamed or removed rules leave dormant entries. Reusing a name reuses its saved schedule.

## Packages and data

- `mwan3-scheduler` provides the read-only rpcd clock and `/etc/config/mwan3_scheduler`.
- `luci-app-mwan3-scheduler` provides the page, weekly evaluator and ACL. Only scheduler configuration is writable through this ACL. The separate procd worker checks committed schedules every 15 seconds.

Example scheduler section for a fictional named rule:

```uci
config schedule
    option rule 'Office'
    option enabled '1'
    list window '12345/09:00/17:00'
    list window '5/22:00/06:00'
```

## Build and test

Run from the repository root with Node.js 20+ and an extracted Linux OpenWrt 25.12 SDK:

```sh
node --test tests/scheduler.test.cjs
SDK=/absolute/path/to/sdk sh tools/build-apks.sh
(cd dist && sha256sum -c SHA256SUMS)
```

The local builder uses the SDK's apk and fakeroot directly. It creates unsigned noarch test packages in dist. Package Makefiles are also provided for OpenWrt build trees. No signing key is included.

## Lab installation

Use a disposable OpenWrt 25.12 instance with working LuCI, rpcd, mwan3 and luci-app-mwan3. Copy both locally built packages into /tmp and verify their hashes against your build. Only for your own verified unsigned packages:

```sh
apk add --allow-untrusted /tmp/mwan3-scheduler-0.2.0-r1.apk /tmp/luci-app-mwan3-scheduler-0.2.0-r1.apk
/etc/init.d/rpcd restart
ubus call mwan3_scheduler clock
```

Sign back into LuCI. Check rule order, saving and reopening an overnight window, disabling the schedule, and unchanged MWAN3 configuration. See the [OpenWrt 25.12.7 VM results](docs/testing.md#lab-results-for-010-r1) for live LuCI checks and limitations.

## Opt in to live scheduling

Use a unique named IPv4 source host rule with all protocols, no other filters, no stickiness, an ordinary named policy and the default 0x3f00 mask. Reserve the ipset name mws_skip_v4. Verify router time and back up preferences first. For the example Office rule, run once after saving the schedule.

```sh
uci add_list mwan3_scheduler.global.live_rule=Office
uci commit mwan3_scheduler
/etc/init.d/mwan3-scheduler enable
/etc/init.d/mwan3-scheduler start
ubus call mwan3_scheduler clock
```

Refresh LuCI. Runtime reports the worker's last decision. Eligible means normal matching. Skipping means new connections continue to later rules. Unsupported, Unmatched and No report require investigation. Other rows remain preview only. The master switch controls both modes. A rule name reused later inherits its opt-in, so remove it before repurposing a name.

To revert, untick scheduling and Save & Apply, or stop and disable the worker before removing packages.

```sh
/etc/init.d/mwan3-scheduler stop
/etc/init.d/mwan3-scheduler disable
uci del_list mwan3_scheduler.global.live_rule=Office
uci commit mwan3_scheduler
iptables -t mangle -S mwan3_rules
```

Remove the packages with `apk del luci-app-mwan3-scheduler mwan3-scheduler`, then restart rpcd. Back up scheduler preferences first.
