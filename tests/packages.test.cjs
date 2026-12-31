// SPDX-License-Identifier: GPL-3.0-only
const test = require('node:test');
const assert = require('node:assert/strict');
const read = file => require('node:fs').readFileSync(file,'utf8');

test('both packages share one semantic version and OpenWrt revision', () => {
	const versions = ['mwan3-scheduler','luci-app-mwan3-scheduler'].map(pkg => {
		const makefile = read(pkg + '/Makefile');
		const [,version] = makefile.match(/^PKG_VERSION:=(\d+\.\d+\.\d+)$/m);
		const [,release] = makefile.match(/^PKG_RELEASE:=([1-9]\d*)$/m);
		return version + '-r' + release;
	});
	assert.equal(versions[0],versions[1]);
});

test('menu, view and access group agree', () => {
	const root = 'luci-app-mwan3-scheduler/';
	const metadata = (dir) => JSON.parse(read(root + 'root/usr/share/' + dir + '/luci-app-mwan3-scheduler.json'));
	const entry = metadata('luci/menu.d')['admin/network/mwan3/scheduler'];
	const access = metadata('rpcd/acl.d')[entry.depends.acl[0]];
	assert.deepEqual(access.read.ubus, {mwan3_scheduler:['clock']});
	assert.match(read(root+'htdocs/luci-static/resources/view/'+entry.action.path+'.js'), /view.extend/);
});
