/** Read Unicode cmap mappings; a declared font can still be missing the actual text glyphs. */
const {readFont}=require('./wechat-font-compatibility.cjs');
function glyphLookup(bytes){
 const cmap=readFont(bytes).table('cmap'),maps=[],seen=new Set();
 for(let i=0;i<cmap.readUInt16BE(2);i++){
  const record=4+i*8,platform=cmap.readUInt16BE(record),encoding=cmap.readUInt16BE(record+2),at=cmap.readUInt32BE(record+4);
  if(platform!==0&&!(platform===3&&[1,10].includes(encoding))||seen.has(at))continue;
  const format=cmap.readUInt16BE(at);if([4,12].includes(format)){maps.push({at,format});seen.add(at);}
 }
 return cp=>{
  for(const {at,format}of maps){
   if(format===12){let lo=0,hi=cmap.readUInt32BE(at+12)-1;while(lo<=hi){const mid=(lo+hi)>>1,p=at+16+mid*12,a=cmap.readUInt32BE(p),b=cmap.readUInt32BE(p+4);if(cp<a)hi=mid-1;else if(cp>b)lo=mid+1;else return cmap.readUInt32BE(p+8)+cp-a;}}
   else if(cp<=65535){const count=cmap.readUInt16BE(at+6)/2;for(let i=0;i<count;i++){const end=cmap.readUInt16BE(at+14+i*2),start=cmap.readUInt16BE(at+16+count*2+i*2);if(cp<start||cp>end)continue;const delta=cmap.readInt16BE(at+16+count*4+i*2),r=at+16+count*6+i*2,offset=cmap.readUInt16BE(r),g=offset?cmap.readUInt16BE(r+offset+(cp-start)*2):cp;return g?(g+delta)&65535:0;}}
  }
  return 0;
 };
}
function missingGlyphs(lookup,text){return [...new Set([...text].filter(char=>!/[\s\u200b-\u200f\ufeff]/u.test(char)&&!lookup(char.codePointAt(0))))];}
module.exports={glyphLookup,missingGlyphs};
