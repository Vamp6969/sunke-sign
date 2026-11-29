// Run: node test.js — checks the fixed warning rules on the sample documents.
const assert = require('assert');
const fs = require('fs');
const r = require('./rules');
const read = (f) => fs.readFileSync(`samples/${f}.txt`, 'utf8');
const ids = (f, told) => r.analyze(read(f), r.parseTold(told)).flags.map((x) => x.id);

const hi = r.analyze(read('hindi-loan'), r.parseTold('पचास हज़ार, 2 टका महीना'));
assert.deepStrictEqual([hi.facts.amount, hi.facts.rate, hi.facts.period, hi.facts.annualRate], [50000, 3, 'month', 36]);
for (const id of ['interest', 'blanks', 'land', 'told-rate', 'penalty', 'change', 'waiver']) assert(hi.flags.some((f) => f.id === id), id);
assert(!hi.flags.some((f) => f.id === 'told-amount'));

const en = ids('english-loan', '30000 loan at 2 percent');
for (const id of ['interest', 'gold', 'told-rate', 'penalty', 'change', 'waiver']) assert(en.includes(id), id);

// A fair loan: no warnings, and "No property is pledged" must not trigger one.
assert.deepStrictEqual(ids('english-fair', '25000 at 7 percent a year'), []);

assert.deepStrictEqual(r.parseTold('1.5 lakh at 24% yearly'), { amount: 150000, rate: 24, period: 'year' });
assert.strictEqual(r.analyze('Interest 2 रुपये सैकड़ा').facts.annualRate, 24);
assert(r.keywordAnswer(read('hindi-loan'), 'ज़मीन का ज़िक्र है क्या?').found);
assert(!r.keywordAnswer(read('english-fair'), 'is there any insurance?').found);
console.log('all rule checks passed');

// Kannada
const kn = r.analyze(read('kannada-loan'), r.parseTold('40 ಸಾವಿರ, ತಿಂಗಳಿಗೆ 2 ಶೇಕಡಾ'));
assert.deepStrictEqual([kn.facts.amount, kn.facts.rate, kn.facts.period, kn.facts.annualRate, kn.facts.blanks], [40000, 5, 'month', 60, 1]);
for (const id of ['interest', 'blanks', 'land', 'told-rate', 'penalty', 'change', 'waiver']) assert(kn.flags.some((f) => f.id === id), 'kn ' + id);
assert(kn.flags.every((f) => f.msg.kn));
assert.deepStrictEqual(r.parseTold('೫೦ ಸಾವಿರ ರೂಪಾಯಿ'), { amount: 50000, rate: null, period: null });
assert(r.keywordAnswer(read('kannada-loan'), 'ಜಮೀನು ಬಗ್ಗೆ ಏನಾದರೂ ಇದೆಯಾ').found);
console.log('kannada rule checks passed');
