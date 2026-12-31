// SPDX-License-Identifier: GPL-3.0-only
const test = require('node:test');
const assert = require('node:assert/strict');
const read = p => require('node:fs').readFileSync(p, 'utf8');
const js = p => read('luci-app-mwan3-scheduler/htdocs/luci-static/resources/' + p + '.js');
const base = { extend: obj => obj };
const engine = Function('baseclass', js('mwan3_scheduler'))(base);
const {evaluate, catchAll} = engine;
const work = ['12345/09:00/17:00'];

test('inclusive start and exclusive end', () => {
	assert.deepEqual(evaluate(work,1,'08:59'), {on:false,next:540});
	assert.deepEqual(evaluate(work,1,'09:00'), {on:true,next:1020});
	assert.deepEqual(evaluate(work,5,'17:00'), {on:false,next:540});
});
test('overnight wrap uses start day', () => {
	assert.deepEqual(evaluate(['7/22:00/06:00'],1,'05:59'), {on:true,next:360});
	assert.equal(evaluate(['7/22:00/06:00'],1,'06:00').on,false);
});
test('overlap and touching periods merge', () => {
	assert.deepEqual(evaluate([...work,'1/16:00/18:00','1/18:00/19:00'],1,'15:00'), {on:true,next:1140});
});
test('continuous week has no upcoming change', () => {
	assert.deepEqual(evaluate(['1234567/00:00/12:00','1234567/12:00/00:00'],3,'23:59'), {on:true,next:null});
});
test('reject malformed and zero-length intervals', () => {
	for (const v of ['/09:00/17:00','8/01:00/02:00','1/24:00/02:00','1/12:00/12:00'])
		assert.throws(() => evaluate([v],1,'12:00'));
});
test('protect fallback and restrict ACL', () => {
	assert.ok(catchAll({proto:'all',dest_ip:'0.0.0.0/0'}));
	assert.ok(!catchAll({src_ip:'192.0.2.8'}));
	const acl=JSON.parse(read('luci-app-mwan3-scheduler/root/usr/share/rpcd/acl.d/luci-app-mwan3-scheduler.json'));
	assert.deepEqual(acl['luci-app-mwan3-scheduler'].write,{uci:['mwan3_scheduler']});
});
test('LuCI lists rules in order and saves selected schedules only', async () => {
	const writes=[];
	const uci={
		sections: (c,t) => t === "rule" && c === 'mwan3' ? [{'.name':'Office',src_ip:'192.0.2.8'},{'.name':'All'}] : [],
		get:()=> undefined, add:()=> 's1', set:(...args)=>writes.push(args), save:async()=>{}
	};
	const E=()=>({appendChild(){},replaceChildren(){}});
	const view=Function('view','rpc','uci','engine','E','poll','ui',js('view/mwan3/scheduler'))(
		base,{declare:()=>()=>{}},uci,engine,E,{add(){}},{changes:{init(){}}});
	view.render([null,null,{day:1,time:'10:00'}]);
	assert.deepEqual(view.rows.map(r=>r.name),['Office','All']);
	Object.assign(view.rows[0],{enabled:true,windows:work,dirty:true});
	await view.handleSave();
	assert.ok(writes.every(([c])=>c==='mwan3_scheduler'));
	assert.deepEqual(writes.slice(1).map(w=>w[3]),['Office','1',work]);
});
