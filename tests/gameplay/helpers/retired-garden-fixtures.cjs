const root='../../../temp/gameplay-tests/';
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require(root+'gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require(root+'gameplay/levels/LocalLevelCatalog.js');
const {prepareGardenLevelRecipe}=require(root+'gameplay/levels/GardenLevelRecipes.js');
const record=()=>({clears:1,bestScore:3000,bestStars:2});
function disk(){const data=new Map();return {failKey:null,writes:0,getItem:k=>data.get(k)??null,setItem(k,v){if(this.failKey===k||this.failKey==='*')throw Error('quota');this.writes++;data.set(k,v);}};}
function retiredFixture(theme='fruit',tier='advanced',intro=20){
 const storage=disk(),source={...LOCAL_CAMPAIGN,migrateProfile:undefined,gardenAccess:()=>true,prepare:prepareGardenLevelRecipe};
 const old=new LocalPlaySession(storage,source),p=old.snapshot();
 p.character.experience=30*76*75;p.wallet.coins=4321;p.inventory={hammer:9,shuffle:8,hint:7};
 for(const t of ['fruit','pet','ocean']){
  for(let n=1;n<=intro;n++)p.levels[`${t}.intro.${String(n).padStart(3,'0')}`]=record();
  for(const kind of ['advanced','master'])for(let n=1;n<=3;n++)p.levels[`${t}.${kind}.${String(n).padStart(3,'0')}`]=record();
 }
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
 const id=`${theme}.${tier}.004`;old.start(id);old.submit(old.hint());
 const saved=old.snapshot();return {storage,source,id,old,saved};
}
module.exports={disk,record,retiredFixture};
