const fs = require('node:fs');
let setup = fs.readFileSync('test/integration/poc.mysql.js', 'utf8').split('    const today =')[0];
setup = setup.replaceAll('crm_poc_test_', 'crm_purchase_test_').replace("const service = require('../../src/services/poc.service');", "const service = require('../../src/services/purchase.service');");
const body = fs.readFileSync('test/integration/purchase-cases.txt', 'utf8');
const ending = fs.readFileSync('test/integration/poc.mysql.js', 'utf8').split('  } finally {')[1].replaceAll('crm_poc_test_', 'crm_purchase_test_');
fs.writeFileSync('test/integration/purchase.mysql.js', setup + body + '\n  } finally {' + ending);
