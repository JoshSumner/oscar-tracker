import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNominees, parseRuntime, slug } from '../scripts/parse_wikipedia.mjs';
const cats = [{ id: 'actor', article: 'Best Actor' }, { id: 'live-short', article: 'Best Live Action Short' }];

test('reads winners, linked titles and red links', () => {
  const { films } = parseNominees(`{{Award category|#F9EFAA|[[Academy Award for Best Actor|Best Actor]]}}
* '''[[A B]] – ''[[Film One (2025 film)|Film One]]'' as X ‡'''
** [[C D]] – ''Film Two'' as Y<ref>''Not A Film''</ref>
| {{Award category|#F9EFAA|[[Academy Award for Best Live Action Short Film|Short]]}}
* '''''[[Film Three]]'' – E F ‡'''
** ''{{ill|Butcher's Stain|de|Butcher’s Stain}}'' – G H
*
|}`, cats);
  assert.deepEqual(films.map(f => [f.id, f.article, f.nominations[0].who, f.nominations[0].won]), [
    ['film-one', 'Film One (2025 film)', 'A B', true], ['film-two', null, 'C D', undefined],
    ['film-three', 'Film Three', undefined, true], ['butchers-stain', null, undefined, undefined]]);
});
test('ignores the commented-out template and rejects unknown categories', () => {
  assert.equal(parseNominees('<!-- {{Award category|#F|[[Academy Award for Best Actor|x]]}}\n*\n -->', cats).films.length, 0);
  assert.throws(() => parseNominees('{{Award category|#F|[[Academy Award for Best Stunts|x]]}}', cats), /Unknown category/);
});
test('runtimes and ids', () => {
  assert.equal(parseRuntime('| runtime = 137 minutes<ref>x</ref>'), 137);
  assert.equal(parseRuntime('| runtime = \n| x = 1'), null);
  assert.equal(slug("If I Had Legs I'd Kick You"), 'if-i-had-legs-id-kick-you');
  assert.equal(slug('Sirāt'), 'sirat');
});
