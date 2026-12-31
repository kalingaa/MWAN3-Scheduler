# Design and verification

## First release verification

On the BPI-R4 running OpenWrt 25.12.7, the 0.2.0-r1 to 0.3.0-r1 upgrade preserved the scheduler configuration and existing MWAN3 rule chain. At midnight two live rules switched to Skipping and the running ipset contained both sources. A scheduled WAN subsequently connected and MWAN3 reported it online. The reverse transitions were exercised in the VM. No hardware outage was induced for testing.

The first release promotes the tested APK pair. The package inputs match the release tree and the installed worker, init script, RPC, LuCI scripts, menu and ACL matched the corresponding source hashes. Both APKs passed apk verification. Verify checksums against the release before installation.

## Data flow

The LuCI view reads named rules from mwan3 in UCI order and joins schedules by rule name. The clock RPC reads the router's ISO weekday, local time, date and offset in one call. The browser evaluates weekly periods and refreshes every 15 seconds. The preview cannot determine the actual WAN of a connection. Rule order, other matches, stickiness and WAN health still matter.

The editor stages changes in memory. Save writes only mwan3_scheduler via LuCI's pending UCI transaction. Save & Apply uses LuCI's shared apply mechanism. Review unrelated pending changes first. Disabling a row retains its windows. New schedule sections receive permanent IDs after saving.

## WAN control checks on OpenWrt 25.12.7 (0.3.0-r1)

Use an isolated VM with LAN management and a separate tracked uplink. Test a dedicated static WAN on an empty bridge in the wan firewall zone. Never use a management link for this test.

1. Save an inactive period with the WAN master off. Verify the interface stays up.
2. Enable WAN scheduling. Check netifd status for up=false and autostart=false. Add a period containing the current time and verify both become true.
3. Remove that period. After the scheduled disconnect, disable the WAN master. Confirm the worker reconnects the interface. Manually stop it and run the worker again. Confirm autostart stays false.
4. With the test interface up again, simulate missing backup tracking in a disposable worker copy by pointing its tracker directory to an empty location. Verify Held and up=true.
5. Check rule schedule isolation and persistence with the browser test. The VM exercised the actual netifd transitions and missing-tracker case. No physical port power control is involved.

## Live trial on OpenWrt 25.12.7 (0.2.0-r1)

The procd worker compares exact iptables-nft specifications. Outside the window it replaces each selected jump in place with the same jump guarded by a negated source ipset lookup. A single noflush transaction deletes by specification and inserts at the previous position. Only changed rule counters reset. The worker never commits MWAN3 settings or clears connection marks. Keep other rule edits separate from transitions because a simultaneous reorder can invalidate positions.

The worker refreshes 45-second skips every 15 seconds. On worker failure the guard becomes inert after expiry. Stopping the service normally removes guards. A chain rebuild can briefly restore ordinary matching until reconciliation. Allow for clock synchronization at boot. Runtime is a recent decision, not a probe of the WAN used by a client.

Verified in disposable x86-64 QEMU with synthetic rules and kernel 6.12.122.

- Compared the original chain with the chain after stopping the service byte for byte. Verified membership expiry without refresh and reapplication after recreating the chain with two adjacent source rules.
- Bound fresh ICMP probes to a test source. The host rule counted traffic inside the window. Outside, its counter stayed zero and the fallback counter increased.
- Injected wall times into a temporary worker copy for a daily 07:00–00:00 schedule. Expected eligible at 23:59, skipping at 00:00 and 06:59, eligible at 07:00.
- Downgraded to the preview APKs and upgraded again. Confirmed scheduler preferences were identical.

## Repeatable local checks

Run from the repository root with Node 20+:

```sh
node --test tests/*.test.cjs
npm install --no-save --ignore-scripts playwright@1.56.1
./node_modules/.bin/playwright install chromium
node tests/browser.cjs
```

Set EDGE=1 to use installed Microsoft Edge instead. The browser check runs the actual view and evaluator with simulated LuCI APIs. It blocks external requests. It checks order, text rendering, cancel, save, remount and disable. Remounting tests an in-memory settings store, not flash persistence.

Optional local rule check from a trusted machine with an existing SSH host key:

```sh
ssh router 'ubus call uci get "{\"config\":\"mwan3\",\"type\":\"rule\"}"' | node tests/browser.cjs --stdin
```

Use a local SSH alias for router. Never run private rule checks on hosted CI. The harness reads the JSON through stdin and prints only counts on success. At least one editable rule is required.

## OpenWrt lab acceptance

1. Use an isolated 25.12 VM with LuCI and MWAN3. Snapshot it, record package versions, and hash /etc/config/mwan3. Add a named test rule above a catch-all before recording the baseline.
2. Follow the README installation procedure. Verify the clock and compare the scheduler table with MultiWAN Manager → Rules.
3. Save Monday–Friday 09:00–17:00 and Friday 22:00–06:00. Confirm another row is unchanged. Reopen, edit, save twice and check that only one schedule section exists.
4. Verify the next transition across midnight. Check that the catch-all cannot be edited and a read-only account cannot write schedules.
5. Apply, reboot, and confirm schedules persist. Verify MWAN3 configuration hash, rule order and routing are unchanged. Check that sysupgrade -l includes /etc/config/mwan3_scheduler.
6. Upgrade the package pair when a previous release exists. Verify retained settings. Remove both packages, check MWAN3 again and restore the VM snapshot if needed.

Record only sanitized evidence. A successful simulation does not authorize or validate traffic enforcement.

## Lab results for 0.1.0-r1

Tested the unsigned noarch packages in QEMU on the official OpenWrt 25.12.7 x86-64 ext4 image (kernel 6.12.122, 512 MiB RAM), with mwan3 2.12.0-r3 and luci-app-mwan3 26.363.61380~1d5ca2b. The guest used two virtual NICs and synthetic rules. This does not establish hardware compatibility or real WAN failover behavior.

- LuCI displayed Office, https, default_rule_v4 and default_rule_v6 in UCI order. Both default rules were protected.
- Saved Monday–Friday 09:00–17:00 and Friday 22:00–06:00. A second Save & Apply changed the end to 06:30 without duplicating the section. The Thursday midday preview showed Eligible and the next transition at 17:00 UTC (guest timezone).
- The initial warm restart did not restore SSH within the observation period. After stopping QEMU and cold-starting the same disk with a different virtual CPU, the edited windows appeared in LuCI. Both UCI file checksums matched. The original timeout's cause is unknown.
- A temporary read-only rpcd session had scheduler UCI read access and was denied write access. The scheduler file appeared in sysupgrade -l. A firmware flash was not performed.
- A separate guest reboot logged a clean filesystem shutdown and machine restart. QEMU was configured to exit at reset and the host relaunched the same disk. The new boot ID, both original checksums, the clock RPC and the routing table were verified.
- After apk del and rpcd restart, both scheduler executables were absent, the modified preferences remained byte-identical, and MWAN3 remained running with the original configuration, rule order and IPv4 routes.
- There is no prior scheduler release to upgrade from. Test upgrades when a second version exists. This was a single virtual WAN test, with no multi-link traffic validation.
