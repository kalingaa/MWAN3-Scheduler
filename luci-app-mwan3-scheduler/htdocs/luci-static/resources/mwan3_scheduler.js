// SPDX-License-Identifier: GPL-3.0-only
'use strict';
'require baseclass';

function minute(t) {
	if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t)) throw Error('Use HH:MM in 24-hour time.');
	return Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
}

/**
 * Evaluate start-day windows (e.g. 12345/09:00/17:00) in router wall time.
 * Return the next actual state transition as minutes since Monday 00:00.
 * A null transition means the state is constant over the whole week.
 */
function evaluate(windows, day, time) {
	if (!Number.isInteger(day) || day < 1 || day > 7) throw Error('Invalid router weekday.');
	const now = (day - 1) * 1440 + minute(time);
	const week = 10080;
	const spans = [];
	for (const entry of windows) {
		const [days, start, end, extra] = entry.split('/');
		if (!/^[1-7]+$/.test(days) || extra != null) throw Error('Select at least one day per period.');
		const a = minute(start), b = minute(end);
		if (a === b) throw Error('Start and end must differ.');
		for (const d of days) {
			const from = (Number(d) - 1) * 1440 + a;
			spans.push([from, from + (b - a + 1440) % 1440]);
		}
	}
	// Treat the week as circular so Sunday night can extend into Monday.
	// A half-open interval [start, end) changes state exactly at the end.
	const active = t => spans.some(([a,b]) => (t - a + week) % week < b - a);
	const on = active(now);
	let next = Infinity;
	// Check the union at each boundary. A second window may still be active.
	for (const pair of spans) {
		for (const t of pair) {
			const delta = (t - now + week) % week || week;
			if (delta < next && active(now + delta) !== on) next = delta;
		}
	}
	return { on, next: next === Infinity ? null : (now + next) % week };
}

// Protect fallback rules independent of their user-defined names or policy.
function catchAll(rule) {
	return (!rule.proto || rule.proto === 'all') &&
		['src_ip','dest_ip','src_port','dest_port','src_iface','ipset'].every(k =>
			!rule[k] || (k.endsWith('_ip') && ['0.0.0.0/0', '::/0'].includes(rule[k])));
}

return baseclass.extend({ evaluate, catchAll });
