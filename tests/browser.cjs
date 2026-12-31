// SPDX-License-Identifier: GPL-3.0-only
// Browser smoke test. The production view runs against an isolated in-memory
// UCI store. Optional stdin is the output of "ubus call uci get" for mwan3.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = name => fs.readFileSync('luci-app-mwan3-scheduler/htdocs/luci-static/resources/' + name + '.js', 'utf8');
const live = process.argv.includes('--stdin');
const rules = live ? Object.values(JSON.parse(fs.readFileSync(0, 'utf8')).values)
	.filter(r => r['.type'] === 'rule').sort((a,b) => a['.index'] - b['.index']) :
	[{'.name':'Office', src_ip:'192.0.2.7', use_policy:'<b>Office</b>'}, {'.name':'Fallback'}];

async function run() {
	const browser = await chromium.launch(process.env.EDGE ? {channel:'msedge'} : {});
	try {
		const page = await browser.newPage();
		await page.route('**/*', route => route.abort());
		page.setDefaultTimeout(4000);
		await page.evaluate(({rules, engineSource, viewSource}) => {
			// Mirror LuCI's different handling of scalar HTML and child arrays.
			function E(tag, attrs, children) {
				const node = document.createElement(tag);
				for (const [key,value] of Object.entries(attrs || {})) {
					if (typeof value === 'function') node.addEventListener(key,value);
					else node.setAttribute(key,value);
				}
				if (typeof children === 'string') node.innerHTML = children;
				else if (children != null) node.append(...[].concat(children));
				return node;
			}
			const store = {global:{}};
			const cfg = 'mwan3_scheduler';
			function check(c) { if (c !== cfg) throw Error('Unexpected UCI write'); }
			const uci = {
				load: async () => {},
				get: (c,s,k) => store[s][k],
				sections: (c,t) => c === 'mwan3' ? (t === 'rule' ? rules : [{'.name':'TestWAN',enabled:'1'}]) : Object.values(store).filter(s => t === 'schedule' ? s.rule : s.interface),
				add(c) {
					check(c);
					const id = 'row' + Object.keys(store).length;
					store[id] = {'.name':id};
					return id;
				},
				set(c,s,k,v) { check(c); store[s][k] = v; },
				save: async () => {}
			};
			const ui = {
				showModal: (_, children) => document.body.append(E('aside', {}, children)),
				hideModal: () => document.querySelector('aside').remove(),
				changes:{init(){}}
			};
			const base = {extend: o => o};
			const engine = Function('baseclass', engineSource)(base);
			window.clockData = {day:1,time:'09:00',zone:'+0000',date:'2026-01-05',runtime:{'wan:TestWAN':'Down'}};
			window.mockConfig = store;
			const rpc = {declare: () => async () => window.clockData};
			window.mount = async () => {
				window.view = Function('view','rpc','engine','uci','ui','E','poll',viewSource)(
					base,rpc,engine,uci,ui,E,{add(){}});
				document.body.replaceChildren(view.render(await view.load()));
			};
			return window.mount();
		}, {rules,engineSource:source('mwan3_scheduler'),viewSource:source('view/mwan3/scheduler')});

		const rows = page.locator('tbody').first().locator('tr');
		assert.equal(await rows.count(),rules.length);
		assert.ok(await page.evaluate(names => view.rows.every((r,i) => r.name === names[i]),
			rules.map(r => r['.name'])));
		if (!live) assert.equal(await page.locator('tbody b').count(),0);
		const editable = rows.filter({has:page.locator('button')});
		const row = editable.first();
		const toggle = row.locator('input');
		await toggle.click();
		await page.getByText('Cancel',{exact:true}).click();
		assert.equal(await toggle.isChecked(),false);
		await toggle.click();
		await page.locator('aside input[type=text]').last().fill('00:00');
		await page.getByText('Use schedule',{exact:true}).click();
		const preview = row.locator('td').nth(4), runtime = row.locator('td').nth(6);
		assert.equal(await preview.innerText(),'Active');
		assert.equal(await runtime.innerText(),'Preview only');
		await page.evaluate(async () => { await view.handleSave(); await mount(); });
		for (const [time, raw, expected] of [['09:00','Eligible','Active'], ['00:00','Skipping','Inactive'],
			['00:00','Unchanged','Unmanaged'], ['09:00','Unmatched','Unmatched']]) {
			await page.evaluate(async ([time, raw]) => {
				const name = view.rows.find(r => !r.locked).name;
				mockConfig.global.live_rule = [name];
				clockData.runtime[name] = raw;
				clockData.time = time;
				await mount();
			}, [time, raw]);
			assert.equal(await runtime.innerText(), expected);
			assert.equal(await preview.innerText(), time === '00:00' ? 'Inactive' : 'Active');
		}
		assert.equal(await toggle.isChecked(),true);
		await toggle.click();
		await page.evaluate(async () => { await view.handleSave(); await mount(); });
		assert.equal(await toggle.isChecked(),false);
		assert.match(await row.innerText(),/09:00–00:00/);
		assert.equal(await preview.innerText(),'Unmanaged');
		const wan = page.getByLabel('Schedule WAN TestWAN');
		const master = page.getByLabel('Enable WAN scheduling');
		assert.equal(await master.isChecked(),false);
		await wan.click();
		await page.getByText('Use schedule',{exact:true}).click();
		await page.evaluate(async () => { await view.handleSave(); await mount(); });
		assert.equal(await wan.isChecked(),true);
		assert.equal(await master.isChecked(),false);
		await master.click();
		await page.evaluate(async () => { await view.handleSave(); await mount(); });
		assert.equal(await master.isChecked(),true);
		assert.equal(await toggle.isChecked(),false);
		assert.match(await page.locator('tbody').last().innerText(),/Connect/);
		console.log('PASS: %d ordered rules, %d editable. Cancel, save, reopen and disable passed.',rules.length,await editable.count());
	} finally { await browser.close(); }
}
run().catch(error => { console.error(live ? 'Private fixture check failed: '+error.name : error); process.exitCode=1; });
