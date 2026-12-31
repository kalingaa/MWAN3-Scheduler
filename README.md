# MWAN3 Scheduler

OpenWrt 25.12 • LuCI • GPL-3.0-only

**[Download v0.3.1](https://github.com/kalingaa/MWAN3-Scheduler/releases/tag/v0.3.1)** · [Installation](#installation) · [Enable live rules](#opt-in-to-live-scheduling)

Schedule selected MWAN3 rules and WAN connections by weekday and router time. Rules start in preview mode and require a one-time UCI opt-in per rule. WAN scheduling has a separate switch and starts off. Use this for routing preferences, not access control or enforcing usage limits.

[Development and releases](CONTRIBUTING.md) · [Change history](CHANGELOG.md) · [Testing and architecture](docs/testing.md) · [License](LICENSE)

## Try a schedule

Open **Network → MultiWAN Manager → Scheduler** with an administrator account.
Rules appear in MWAN3 order. Edit a named rule, select weekdays and enter 09:00 to 17:00. Choose **Use schedule**, then **Save & Apply**. LuCI applies all pending changes, so check for unrelated edits first.

- **Active** means the rule can match new connections. **Inactive** means new connections continue to later rules. **Unmanaged** means the scheduler leaves normal MWAN3 behaviour in place.
- Start is inclusive and end exclusive. A Friday 22:00–06:00 window ends on Saturday. Overlapping windows combine. Equal endpoints are invalid.
- The clock comes from the router, refreshed every 15 seconds. Next change shows the next weekly wall-clock boundary, without predicting DST adjustments.
- Untick a schedule to retain its periods. Turning off the master switch restores ordinary matching for all live rows. Anonymous and catch-all rules are protected.
- Schedules use rule names. Renamed or removed rules leave dormant entries. Reusing a name reuses its saved schedule.

## Schedule WAN interfaces

Open **WAN interfaces** below the rules table. Edit a WAN, choose its connected hours in router time, then select **Use schedule**. You can save periods while **Enable live WAN scheduling** is off. To enforce them, turn it on and use **Save & Apply**. Check the Runtime column after the next worker cycle.

- A checked WAN follows its periods. During connected hours it can wake a manually stopped WAN. Outside them, netifd takes the logical interface down, interrupting sessions. This does not power off the modem. No network configuration is rewritten.
- A disconnect requires a different device that is up, tracked online by MWAN3 and outside the set scheduled for disconnection. **Held · no backup** means the worker will retry. This safeguard cannot ensure a particular policy has a usable fallback, or recover a backup that fails later.
- Turning off the WAN master or a row restores interfaces the worker disconnected. Other manually stopped interfaces stay down. Ownership is tracked in RAM. Stopping the service normally also restores owned links. If the worker fails while a WAN is down, use LuCI Network → Interfaces → Restart for that WAN to recover manually.
- Only named, enabled IPv4 MWAN3 interfaces with dedicated static or DHCP devices in the wan firewall zone are supported. The worker checks direct device sharing and interface aliases. Verify device topology before scheduling. A boot or network reload can bring a WAN online before the worker runs. Allow for the 15-second polling interval and link setup time.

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
node --test tests/*.test.cjs
SDK=/absolute/path/to/sdk sh tools/build-apks.sh
(cd dist && sha256sum -c SHA256SUMS)
```

The local builder uses the SDK's apk and fakeroot directly. It creates unsigned noarch test packages in dist. Package Makefiles are also provided for OpenWrt build trees. No signing key is included.

## Installation

Tested on OpenWrt 25.12.7 with MWAN3 2.12.0-r3 and iptables-nft. Start with working LuCI, rpcd, mwan3 and luci-app-mwan3. Back up your configuration and keep local management access. Copy both APKs and SHA256SUMS from the same release to /tmp. These noarch packages are unsigned. Check the source and trust the publisher before installing. The checksums detect corruption. Restarting rpcd can end your LuCI session.

```sh
cd /tmp
sha256sum -c SHA256SUMS || exit 1
apk add --allow-untrusted ./mwan3-scheduler-0.3.1-r1.apk ./luci-app-mwan3-scheduler-0.3.1-r1.apk || exit 1
/etc/init.d/rpcd restart
/etc/init.d/mwan3-scheduler enable
/etc/init.d/mwan3-scheduler running || /etc/init.d/mwan3-scheduler start
ubus call mwan3_scheduler clock
```

Sign back into LuCI. Check rule order, saving and reopening an overnight window, disabling the schedule, and unchanged MWAN3 configuration. See the [OpenWrt 25.12.7 VM results](docs/testing.md#lab-results-for-010-r1) for live LuCI checks and limitations.

## Opt in to live scheduling

Use a unique named IPv4 source host rule with all protocols, no other filters, no stickiness, an ordinary named policy and the default 0x3f00 mask. Reserve the ipset name mws_skip_v4. Verify router time and back up preferences first. For the example Office rule, run once after saving the schedule.

```sh
uci add_list mwan3_scheduler.global.live_rule=Office
uci commit mwan3_scheduler
sleep 16
ubus call mwan3_scheduler clock
```

Refresh LuCI. Runtime reports the worker's last decision. The underlying clock RPC and logs retain Eligible, Skipping and Unchanged for compatibility. Unsupported, Unmatched and No report require investigation. Other rows remain preview only. The rule master controls rule enforcement and preview independently of the WAN switch. A rule name reused later inherits its opt-in, so remove it before repurposing a name.

## Upgrade and rollback

Upgrading from 0.3.0 only changes the rule labels in LuCI. No schedule migration is required. For an upgrade from a previous build, save /etc/config/mwan3_scheduler off the router, keep the old APK pair, install both new packages together and compare saved schedules and Runtime. Existing live selections can take effect immediately.

To revert, turn off both scheduling switches and use Save & Apply. Confirm WAN connectivity and the original rules before removal. Omit the Office lines unless you opted in that example.

```sh
/etc/init.d/mwan3-scheduler stop
/etc/init.d/mwan3-scheduler disable
uci del_list mwan3_scheduler.global.live_rule=Office
uci commit mwan3_scheduler
iptables -t mangle -S mwan3_rules
```

Remove the packages with `apk del luci-app-mwan3-scheduler mwan3-scheduler`, then restart rpcd. Back up scheduler preferences first.
