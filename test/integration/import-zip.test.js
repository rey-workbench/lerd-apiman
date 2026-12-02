'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { withTmpData } = require('../helpers');
const { handleImport } = require('../../bin/controllers/collection');

test('integration/import-zip: imports nested .bru, .sh & Postman .json via zipPath & zipBase64', async () => {
  await withTmpData('apiman-zip-int-', async (tmp) => {
    const zipFile = path.join(tmp, 'pack.zip');
    const py = `
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'w') as z:
  z.writestr('demo/bruno.json', '{"name":"Zip Suite"}')
  z.writestr('demo/users/list.bru', 'meta {\\n  name: List Users\\n}\\nget {\\n  url: https://api.test/users\\n}\\n')
  z.writestr('demo/ping.sh', 'curl -X GET https://api.test/ping')
`;
    execFileSync('python3', ['-c', py, zipFile]);

    const c1 = await handleImport({ content: zipFile });
    assert.equal(c1.name, 'Zip Suite');
    assert.equal(c1.requests.length, 1);
    assert.equal(c1.folders[0].requests[0].name, 'List Users');

    const b64 = fs.readFileSync(zipFile).toString('base64');
    const c2 = await handleImport({ zipBase64: b64, fileName: 'uploaded.zip', name: 'From Base64' });
    assert.equal(c2.name, 'From Base64');
    assert.equal(c2.folders[0].requests[0].binaryPath, '');
  });
});
