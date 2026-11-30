#!/usr/bin/env node
const path = require('node:path');
const { checkEnvironment } = require('./lib/cocos-environment.cjs');
const version = require('../package.json').creator.version;
const editor = process.env.COCOS_CREATOR_BIN || `/Applications/Cocos/Creator/${version}/CocosCreator.app/Contents/MacOS/CocosCreator`;
try { console.log(JSON.stringify({ status: 'passed', ...checkEnvironment(path.resolve(editor)) }, null, 2)); }
catch (error) { console.error(error.message); process.exitCode = 1; }
