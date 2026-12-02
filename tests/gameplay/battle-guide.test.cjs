const test=require('node:test'),assert=require('node:assert/strict');
const {defaultPreferences,loadPreferences,savePreferences,SETTINGS_KEY}=require('../../temp/gameplay-tests/ui/gameplay/controllers/AdventurePreferences.js');
test('missing or invalid vibration preferences default to on and saved choices take precedence',()=>{
 const p=defaultPreferences();assert.equal(p.vibration,true);assert.equal(p.battleGuideSeen,false);
 assert.equal(loadPreferences({getItem:()=>null}).vibration,true);
 for(const vibration of [undefined,'yes',1,null])assert.equal(loadPreferences({getItem:()=>JSON.stringify({vibration})}).vibration,true);
 for(const vibration of [false,true])assert.equal(loadPreferences({getItem:()=>JSON.stringify({vibration})}).vibration,vibration);
});
test('older battle history skips first-entry help while an explicit guide preference remains authoritative',()=>{
 for(const saved of [{guideSeen:true},{introRunId:'old-run'}])assert.equal(loadPreferences({getItem:()=>JSON.stringify(saved)}).battleGuideSeen,true);
 assert.equal(loadPreferences({getItem:()=>JSON.stringify({guideSeen:true,battleGuideSeen:false})}).battleGuideSeen,false);
 const values=new Map(),storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)},p={...defaultPreferences(),vibration:false,battleGuideSeen:true};
 assert.ok(savePreferences(storage,p));assert.deepEqual(loadPreferences(storage),p);assert.deepEqual([...values.keys()],[SETTINGS_KEY]);
});
test('guide and settings remain editable shared-shell resources with a native gesture demo and independent toggles',()=>{
 const fs=require('fs'),{script}=require('../../tools/lib/cocos-ui-authoring.cjs'),read=p=>JSON.parse(fs.readFileSync(p)),base='assets/bundles/dialog-ui/';
 const guide=read(base+'dialogs/DialogBattleGuide.prefab'),settings=read(base+'dialogs/DialogSettings.prefab'),shell=read(base+'layouts/DialogShell.prefab.meta').uuid;
 assert.ok(guide.some(o=>o.__type__==='cc.PrefabInfo'&&o.asset?.__uuid__===shell));assert.equal(guide.filter(o=>/^DemoPiece_\d$/.test(o._name||'')).length,3);
 const demo=guide.find(o=>o._name==='LinkDemo');assert.ok(demo._components.some(r=>guide[r.__id__].__type__==='cc.Animation'&&guide[r.__id__].playOnLoad));
 const clip=read(base+'animations/GuideDrag.anim');assert.equal(clip[0].wrapMode,2);
 const bindings=clip[0]._tracks.map(r=>clip[clip[r.__id__]._binding.path.__id__]._paths.map(p=>typeof p==='string'?p:clip[p.__id__].path||clip[p.__id__].component).join(':'));
 for(const path of ['DragHand:position','Match/ConnectionStroke:scale','Match:cc.UIOpacity:opacity'])assert.ok(bindings.includes(path),path);
 const body=settings.find(o=>o.__type__===script('DialogContentView'));assert.deepEqual(body.offToggleRoots,[]);
 assert.equal(body.toggleRoots.filter(r=>settings[r.__id__]._name==='VibrationToggle').length,2);
 for(const {__id__: section} of body.sections){
  const rows=settings[section]._children.map(ref=>settings[ref.__id__]);
  const captions=['Sound','Vibration','Language','Journey'].map(name=>rows.find(row=>row._name===name+'Row')._children.map(ref=>settings[ref.__id__]).find(node=>node._name===name+'RowCaption'));
  assert.equal(new Set(captions.map(node=>node._lpos.x)).size,1);
  for(const caption of captions)assert.equal(caption._components.map(ref=>settings[ref.__id__]).find(component=>component.__type__==='cc.Label')._horizontalAlign,0);
 }
});
