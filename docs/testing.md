# Design and verification

## Data flow

The LuCI view reads named rules from mwan3 in UCI order and joins schedules by rule name. The clock RPC reads the router's ISO weekday, local time, date and offset in one call. The browser evaluates weekly periods and refreshes every 15 seconds. The preview cannot determine the actual WAN of a connection. Rule order, other matches, stickiness and WAN health still matter.

The editor stages changes in memory. Save writes only mwan3_scheduler via LuCI's pending UCI transaction. Save & Apply uses LuCI's shared apply mechanism. Review unrelated pending changes first. Disabling a row retains its windows. New schedule sections receive permanent IDs after saving.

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
