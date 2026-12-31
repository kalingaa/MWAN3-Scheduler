// SPDX-License-Identifier: GPL-3.0-only
'use strict';
'require baseclass';

function minute(t) {
	if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t)) throw Error('Use HH:MM in 24-hour time.');
	return Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
}

function evaluate(windows, day, time) {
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
	const active = t => spans.some(([a,b]) => (t - a + week) % week < b - a);
	const on = active(now);
	let next = Infinity;
	for (const pair of spans) {
		for (const t of pair) {
			const delta = (t - now + week) % week || week;
			if (delta < next && active(now + delta) !== on) next = delta;
		}
	}
	return { on, next: next === Infinity ? null : (now + next) % week };
}

function catchAll(rule) {
	return (!rule.proto || rule.proto === 'all') &&
		['src_ip','dest_ip','src_port','dest_port','src_iface','ipset'].every(k =>
			!rule[k] || (k.endsWith('_ip') && ['0.0.0.0/0', '::/0'].includes(rule[k])));
}

return baseclass.extend({ evaluate, catchAll });
