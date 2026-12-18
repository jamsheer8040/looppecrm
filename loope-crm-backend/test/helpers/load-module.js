const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

// Isolate external dependencies without modifying Node's global module cache.
module.exports = function loadModule(relativePath, dependencies = {}) {
  const filename = path.resolve(__dirname, '../..', relativePath);
  const instance = new Module(filename, module);
  instance.filename = filename;
  instance.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = instance.require.bind(instance);
  instance.require = name => Object.hasOwn(dependencies, name) ? dependencies[name] : originalRequire(name);
  instance._compile(fs.readFileSync(filename, 'utf8'), filename);
  return instance.exports;
};
