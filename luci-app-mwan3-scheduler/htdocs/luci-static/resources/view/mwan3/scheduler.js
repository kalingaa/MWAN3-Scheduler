// SPDX-License-Identifier: GPL-3.0-only
'use strict';
'require view';
'require rpc';
'require poll';
'require ui';
'require uci';
'require mwan3_scheduler as engine';

const cfg = 'mwan3_scheduler';
const clock = rpc.declare({ object: cfg, method: 'clock' });
const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

// Translate worker states only at the display boundary. Keep RPC and log
// values stable for monitoring, and leave diagnostic messages intact.
function ruleStatus(value) {
	switch (value) {
	case 'Eligible': return 'Active';
	case 'Skipping': return 'Inactive';
	case 'Unchanged': return 'Unmanaged';
	default: return value;
	}
}

function label(n) {
	if (n == null) return '—';
	return days[Math.floor(n / 1440)] + ' ' +
		String(Math.floor(n / 60) % 24).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
}

function button(title, action) {
	return E('button', { type:'button', class:'btn cbi-button cbi-button-edit', click:action }, title);
}

// Stage changes in the modal until the user accepts every period.
// Cancelling must leave both the row and the pending UCI transaction intact.
function editor(row, refresh) {
	const periods = E('div');
	const error = E('p', { class:'alert-message warning', style:'display:none' });
	function add(value) {
		const [selected, from, to] = value.split('/');
		const box = E('fieldset', { class:'cbi-section' });
		days.forEach((day, i) => {
			const input = E('input', { type:'checkbox', value:String(i + 1) });
			input.checked = selected.includes(input.value);
			box.appendChild(E('label', { style:'margin-right:1em' }, [input, ' ' + day]));
		});
		box.appendChild(E('div', { style:'margin-top:1em' }, [
			E('input', { type:'text', placeholder:'HH:MM', maxlength:5, style:'width:7em', value:from }), ' to ',
			E('input', { type:'text', placeholder:'HH:MM', maxlength:5, style:'width:7em', value:to }), ' ',
			button('Remove', () => box.remove())
		]));
		periods.appendChild(box);
	}
	(row.windows.length ? row.windows : ['12345/09:00/17:00']).forEach(add);
	ui.showModal('Schedule · ' + row.name, [
		E('p', {}, 'Use 24-hour router time (HH:MM). Midnight is 00:00. Select start days. An earlier end time means the following day. ' + (row.wan ? 'Outside these hours the WAN disconnects, interrupting sessions on that link.' : 'Outside these periods, evaluation continues with the next rule.')),
		periods, button('+ Add period', () => add('12345/09:00/17:00')), error,
		E('div', { class:'right' }, [
			button('Cancel', () => ui.hideModal()), ' ',
			button('Use schedule', () => {
				try {
					const values = Array.from(periods.children, box => {
						const selected = Array.from(box.querySelectorAll('input:checked'), e => e.value).join('');
						const times = Array.from(box.querySelectorAll('input[type=text]'), e => e.value);
						return [selected, ...times].join('/');
					});
					if (!values.length) throw Error('Add a period or disable scheduling in the table.');
					engine.evaluate(values, 1, '00:00');
					row.windows = values;
					row.enabled = true;
					row.dirty = true;
					ui.hideModal();
					refresh();
				} catch (e) {
					error.textContent = e.message;
					error.style.display = '';
				}
			})
		])
	]);
}

return view.extend({
	load: function() {
		// Keep schedules editable if rpcd is temporarily unavailable.
		return Promise.all([uci.load('mwan3'), uci.load(cfg), clock().catch(() => null)]);
	},

	render: function(data) {
		let current = data[2];
		const rules = uci.sections('mwan3', 'rule');
		const saved = uci.sections(cfg, 'schedule');
		// Iterate MWAN3's order. Scheduler sections can be absent or stale
		// after a rename and must never create new MWAN3 rules.
		const rows = this.rows = rules.map(rule => {
			const name = rule['.name'];
			const s = saved.find(item => item.rule === name);
			return { name, rule, id:s && s['.name'], enabled:s && s.enabled === '1',
				windows:s && s.window ? [].concat(s.window) : [],
				locked:rule['.anonymous'] || engine.catchAll(rule) };
		});
		const wanSaved = uci.sections(cfg, 'wan_schedule');
		const wanMaster = this.wanMaster = E('input', { type:'checkbox', 'aria-label':'Enable WAN scheduling' });
		wanMaster.checked = uci.get(cfg, 'global', 'wan_enabled') === '1';
		const wanBody = E('tbody');
		this.wans = uci.sections('mwan3', 'interface').map(item => {
			const name = item['.name'];
			const s = wanSaved.find(v => v.interface === name);
			return { wan:true, name, rule:item, id:s?.['.name'], enabled:s?.enabled === '1',
				windows:[].concat(s?.window || []), locked:item['.anonymous'] || item.enabled !== '1' || item.family === 'ipv6' };
		});
		const all = rows.concat(this.wans);
		const info = E('p');
		const body = E('tbody');
		const live = [].concat(uci.get(cfg, 'global', 'live_rule') || []);
		const master = E('input', { type:'checkbox' });
		master.checked = uci.get(cfg, 'global', 'preview') !== '0';
		this.master = master;
		function refresh() {
			info.textContent = current ? 'Router time · ' + current.date + ' ' + current.time + ' UTC' + current.zone : 'Router clock unavailable';
			body.replaceChildren();
			wanBody.replaceChildren();
			for (const row of all) {
				const report = current?.runtime?.[row.wan ? 'wan:' + row.name : row.name];
				const locked = row.wan ? (row.locked || !report || report === 'Protected') && !row.enabled : row.locked;
				const enabled = row.wan ? wanMaster.checked : master.checked;
				const toggle = E('input', { type:'checkbox', 'aria-label':(row.wan ? 'Schedule WAN ' : 'Schedule ') + row.name });
				toggle.checked = !!row.enabled && !locked;
				toggle.disabled = !!locked;
				toggle.onchange = () => {
					if (toggle.checked && !row.windows.length) {
						toggle.checked = false;
						return editor(row, refresh);
					}
					row.enabled = toggle.checked;
					row.dirty = true;
					refresh();
				};
				let state = row.wan ? 'Unchanged' : 'Unmanaged', next = '—';
				if (enabled && toggle.checked) {
					try {
						if (!current || !row.windows.length) throw Error();
						const result = engine.evaluate(row.windows, current.day, current.time);
						state = row.wan ? (result.on ? 'Connect' : 'Disconnect') : (result.on ? 'Active' : 'Inactive');
						next = label(result.next);
					} catch (e) { state = 'Unavailable'; }
				}
				const summary = row.windows.map(value => {
					const [d,a,b] = value.split('/');
					return E('div', {}, [Array.from(d, n => days[n - 1]).join(' ') + ' ' + a + '–' + b + (b < a ? ' (+1 day)' : '')]);
				});
				const edit = locked ? 'Protected' : button('Edit', () => editor(row, refresh));
				const cells = [row.name + (row.dirty ? ' *' : ''), row.wan ? (row.rule.family === 'ipv6' ? 'IPv6' : 'IPv4') : row.rule.use_policy || '—', toggle,
					summary.length ? summary : '—', state, next, row.wan ? report || 'No report' :
						live.includes(row.name) ? ruleStatus(report) || 'No report' : 'Preview only', edit];
				// LuCI interprets bare strings as HTML. Array children are text or nodes.
				(row.wan ? wanBody : body).appendChild(E('tr', { class:'tr' }, cells.map(v =>
					E('td', { class:'td' }, Array.isArray(v) ? v : [v]))));
			}
		}
		wanMaster.onchange = master.onchange = refresh;
		this.refresh = refresh;
		refresh();
		poll.add(() => clock().then(v => { current = v; }, () => { current = null; }).then(refresh), 15);
		const headers = ['Rule','Policy','Schedule','Periods','Preview','Next change','Runtime','Edit'];
		return E('div', {}, [
			E('h2', {}, 'MWAN3 Scheduler'),
			E('p', { class:'alert-message notice' }, live.length ? 'Live scheduling is configured for selected rules. Runtime shows the last worker report. Changes take effect after Save & Apply. Turning rule scheduling off restores normal matching.' : 'Rules are preview only. WAN scheduling has its own switch below.'),
			E('label', {}, [master, live.length ? ' Enable rule scheduling and preview' : ' Enable schedule preview']),
			info,
			E('div', { style:'overflow-x:auto' }, [
				E('table', { class:'table' }, [
					E('thead', {}, E('tr', { class:'tr' }, headers.map(h => E('th', { class:'th' }, h)))),
					body
				])
			]),
			E('p', {}, 'Active rules can match new connections. Inactive rules let new connections continue to later rules. Unmanaged rules follow MWAN3 normally.'),
			E('p', {}, 'Catch-all and anonymous rules are protected. * Unsaved edit. Use Save & Apply to persist schedules.'),
			E('h3', {}, 'WAN interfaces'),
			E('p', {}, 'Set connected hours. Outside those hours OpenWrt disconnects the interface, ending sessions on it. A disconnect requires another online WAN. Enabling a schedule can bring a manually stopped WAN online.'),
			E('label', {}, [wanMaster, ' Enable live WAN scheduling']),
			E('div', { style:'overflow-x:auto' }, E('table', { class:'table' }, [
				E('thead', {}, E('tr', { class:'tr' }, ['Interface','Family', ...headers.slice(2)].map(h => E('th', { class:'th' }, h)))),
				wanBody
			])),
			E('p', {}, 'Use Save & Apply. Disabling WAN scheduling reconnects interfaces disconnected by the scheduler.')
		]);
	},

	handleSave: function() {
		// Save stages scheduler-only edits. LuCI owns the separate Apply step.
		uci.set(cfg, 'global', 'preview', this.master.checked ? '1' : '0');
		for (const row of this.rows.concat(this.wans)) {
			if (!row.dirty || (row.locked && (!row.wan || row.enabled))) continue;
			if (!row.id) row.id = uci.add(cfg, row.wan ? 'wan_schedule' : 'schedule');
			uci.set(cfg, row.id, row.wan ? 'interface' : 'rule', row.name);
			uci.set(cfg, row.id, 'enabled', row.enabled ? '1' : '0');
			uci.set(cfg, row.id, 'window', row.windows);
		}
		if (this.wanMaster.checked || uci.get(cfg, 'global', 'wan_enabled') === '1')
			uci.set(cfg, 'global', 'wan_enabled', this.wanMaster.checked ? '1' : '0');
		return uci.save().then(() => {
			// rpcd assigns permanent IDs to new anonymous sections on save.
			// Rebind them so the next edit updates the same schedule.
			const saved = uci.sections(cfg, 'schedule');
			for (const row of this.rows.concat(this.wans)) {
				const s = row.wan ? uci.sections(cfg, 'wan_schedule').find(item => item.interface === row.name) : saved.find(item => item.rule === row.name);
				if (s) row.id = s['.name'];
				row.dirty = false;
			}
			this.refresh();
			return ui.changes.init();
		});
	},
	handleReset: function() { location.reload(); }
});
