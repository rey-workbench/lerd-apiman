'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function withTmpData(prefix, fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const prev = process.env.LERD_PLUGIN_DATA;
  process.env.LERD_PLUGIN_DATA = tmp;
  const cleanup = () => {
    if (prev === undefined) delete process.env.LERD_PLUGIN_DATA;
    else process.env.LERD_PLUGIN_DATA = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
  };
  try {
    const res = fn(tmp);
    return res && typeof res.then === 'function' ? res.finally(cleanup) : (cleanup(), res);
  } catch (e) { cleanup(); throw e; }
}

module.exports = { withTmpData };
