// 用真实数据生成可点击原型：npm run data:build && node docs/redesign/build.cjs
const fs = require('node:fs'), path = require('node:path');
const data = fs.readFileSync(path.join(__dirname, '../../apps/web/public/data.json'), 'utf8').replace(/</g, '\\u003c');
const html = fs.readFileSync(path.join(__dirname, 'prototype.src.html'), 'utf8').replace('/*DATA*/null', () => data);
fs.writeFileSync(path.join(__dirname, 'prototype.html'), html);
