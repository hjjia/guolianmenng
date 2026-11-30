const {test}=require('node:test'),assert=require('node:assert/strict');
const {hasImportErrors}=require('../../tools/lib/cocos-environment.cjs');
test('Creator success text does not hide unresolved scripts or missing components',()=>{
 for(const warning of [
  'Error: Failed to resolve __unresolved_0 from pack:///chunks/13/cached.js.',
  '[Assets] Script "47ab5kti" attached to "DialogLoadError" is missing or invalid.',
  '[Assets] Importer exec failed: bad image',
 ])assert.equal(hasImportErrors(warning+'\nbuild success in 20000 ms!'),true);
 assert.equal(hasImportErrors('GPU stall due to ReadPixels\nbuild success in 20000 ms!'),false);
});
