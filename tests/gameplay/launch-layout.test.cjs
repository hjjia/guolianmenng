const {test}=require('node:test'),assert=require('node:assert/strict');
const {launchLayout}=require('../../temp/gameplay-tests/ui/gameplay/LaunchLayout.js');

test('the landscape covers the viewport while the authored interface stays inside every safe edge',()=>{
 const landscape={width:720,height:1556},content={width:720,height:1560};
 for(const [width,height,top,bottom,left,right]of[
  [720,1560,0,0,0,0],[720,1558,87,63,0,0],[720,1231,0,0,0,0],
  [720,960,0,0,0,0],[720,1800,120,80,20,40],[1024,768,30,20,50,10],
 ]){
  const viewport={width,height},l=launchLayout(viewport,landscape,content,{top,bottom,left,right},1);
  assert.ok(landscape.width*l.landscapeScale>=width-1e-6);
  assert.ok(landscape.height*l.landscapeScale>=height-1e-6);
  const x=width/2+l.contentX,y=height/2+l.contentY;
  assert.ok(x-content.width*l.contentScale/2>=left-1e-6);
  assert.ok(x+content.width*l.contentScale/2<=width-right+1e-6);
  assert.ok(y-content.height*l.contentScale/2>=bottom-1e-6);
  assert.ok(y+content.height*l.contentScale/2<=height-top+1e-6);
 }
});
test('fitting honors edited native stage dimensions and the Inspector scale limit',()=>{
 const viewport={width:900,height:2000};
 const original=launchLayout(viewport,{width:720,height:1560},{width:720,height:1560},{top:0,bottom:0},1);
 const edited=launchLayout(viewport,{width:1200,height:2400},{width:1000,height:1800},{top:0,bottom:0},.8);
 assert.notEqual(edited.landscapeScale,original.landscapeScale);
 assert.equal(edited.contentScale,.8);
});
