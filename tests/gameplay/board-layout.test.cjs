const test=require('node:test'),assert=require('node:assert/strict');
const {boardDimensions,boardCellPosition,boardCellAtPoint,fitBoard,BOARD_EDGE_PADDING}=require('../../temp/gameplay-tests/ui/gameplay/BoardLayout.js');

test('rectangular boards are centered and every cell, including the seventh row and column, can be hit',()=>{
 for(const rows of [6,7,9])for(const cols of [6,7,9]){
  const shape={rows,cols},size=boardDimensions(shape);
  const first=boardCellPosition(shape,0,0),last=boardCellPosition(shape,rows-1,cols-1);
  assert.equal(first.x+last.x,0);assert.equal(first.y+last.y,0);
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
   const p=boardCellPosition(shape,row,col);assert.deepEqual(boardCellAtPoint(shape,p.x,p.y),{row,col});
  }
  assert.equal(boardCellAtPoint(shape,-size.width/2-1,0),null);
  assert.equal(boardCellAtPoint(shape,size.width/2,0),null);
  assert.equal(boardCellAtPoint(shape,0,-size.height/2-1),null);
  assert.equal(boardCellAtPoint(shape,0,size.height/2),null);
 }
});
test('board and selected-art padding stay between the header and tools, including short and off-center layouts',()=>{
 for(const height of [960,1080,1280,1558,1800])for(const rows of [6,7,9])for(const cols of [6,7,9])for(const center of [{x:0,y:-120},{x:220,y:600},{x:-220,y:-900}]){
  const area={left:-336,right:336,top:height/2-385,bottom:-height/2+202};
  const v=fitBoard({rows,cols},area,{...center,width:660,height:660});
  const halfWidth=(v.width/2+BOARD_EDGE_PADDING)*v.scale,halfHeight=(v.height/2+BOARD_EDGE_PADDING)*v.scale;
  assert.ok(v.scale>0&&v.scale<=1.1);
  assert.ok(v.x-halfWidth>=area.left-1e-8);assert.ok(v.x+halfWidth<=area.right+1e-8);
  assert.ok(v.y-halfHeight>=area.bottom-1e-8);assert.ok(v.y+halfHeight<=area.top+1e-8);
 }
});
