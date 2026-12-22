import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
async function moduleUrl(file, deps={}) { let {outputText}=ts.transpileModule(await readFile(new URL(file,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2021,module:ts.ModuleKind.ESNext}});for(const [name,url]of Object.entries(deps))outputText=outputText.replace(JSON.stringify(name),JSON.stringify(url)).replace(`'${name}'`,JSON.stringify(url));return `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`; }
const steam=await moduleUrl('../src/lib/steam.ts');
const {projectAverage,parsePlanJson,computeImpactByApp,impactCalculator,lockedItems}=await import(await moduleUrl('../src/lib/plan.ts',{'./steam':steam}));
const game={appid:1,name:'Game',has_achievements:true,achievements_total:4,achievements_unlocked:1,achievements:[{api_name:'done',unlocked:true},{api_name:'next',unlocked:false},{api_name:'third',unlocked:false},{api_name:'fourth',unlocked:false}]};
const item=apiName=>({kind:'achievement',appid:1,game:'Game',apiName,name:apiName});
test('projection ignores duplicates, unlocked and missing targets after refresh',()=>{assert.equal(projectAverage([game],[item('next'),item('next'),item('done'),item('missing')]).mean,50);});
test('empty and malformed plan input fails safely',()=>{assert.throws(()=>parsePlanJson('null'),/Not an Achievement/);assert.deepEqual(parsePlanJson(JSON.stringify({items:[null,{kind:'achievement',appid:NaN,game:'x',apiName:'x',name:'x'}]})),[]);});

test('per-game impact matches the change one more unlock makes to the average', () => {
  const other = { appid: 2, name: 'Other', has_achievements: true, achievements_total: 2, achievements_unlocked: 2, achievements: [] };
  const fresh = { appid: 3, name: 'Fresh', has_achievements: true, achievements_total: 10, achievements_unlocked: 0, achievements: [] };
  const games = [game, other, fresh];
  const impact = computeImpactByApp(games, []);
  // Game: 25% → 50% across two counted games.
  assert.equal(impact.get(1), 12.5);
  // A finished game cannot add anything.
  assert.equal(impact.get(2), 0);
  // Starting a new game joins the average: (25 + 100 + 10) / 3 − 62.5.
  assert.ok(Math.abs(impact.get(3) - (135 / 3 - 62.5)) < 1e-9);
  // Planned unlocks are taken into account.
  assert.equal(computeImpactByApp(games, [item('next')]).get(1), 12.5);
  assert.equal(computeImpactByApp(games, [item('next'), item('third'), item('fourth')]).get(1), 0);
});

test('the fast impact calculator matches a full projection for every sample game', async () => {
  const { games } = JSON.parse(await readFile(new URL('../public/demo.json', import.meta.url), 'utf8'));
  const impact = impactCalculator(games);
  const mean = projectAverage(games, []).mean;
  let compared = 0;
  for (const g of games) {
    const locked = lockedItems(g);
    if (!g.has_achievements || !locked.length) continue;
    for (const added of [locked.slice(0, 1), locked]) {
      const expected = projectAverage(games, added).mean - mean;
      assert.ok(Math.abs(impact(g, added.length) - expected) < 1e-9, `${g.name} +${added.length}`);
      compared++;
    }
  }
  assert.ok(compared > 100);
});
