// A bounded, target-aware player. It uses only public board data and legal connections.
function bestConnection(board,adjacent){
 const cells=board.cells.filter(c=>c.active&&c.piece),byId=new Map(cells.map(c=>[c.id,c]));
 const edges=new Map(cells.map(c=>[c.id,cells.filter(n=>n!==c&&n.piece.kind===c.piece.kind&&adjacent(board,c.id,n.id)).map(n=>n.id)]));
 let best=null,bestScore=-Infinity,budget=5000;
 function walk(path,kind){
  if(--budget<0)return;
  if(path.length>=3){
   const remaining=board.objectives.find(g=>g.kind===kind)?.remaining||0;
   const special=path.filter(id=>byId.get(id).piece.effect).length;
   const score=Math.min(remaining,path.length)*4+path.length+(path.length>=6?5:0)+special*7+(board.bridgeRequired&&!board.bridge.activated?Math.min(3,Math.floor(path.length/4))*3:0);
   if(score>bestScore){bestScore=score;best=[...path];}
  }
  if(path.length===10)return;
  for(const id of edges.get(path[path.length-1]))if(!path.includes(id))walk([...path,id],kind);
 }
 // Targets first makes the fixed search budget meaningful on large connected components.
 cells.sort((a,b)=>(board.objectives.find(g=>g.kind===b.piece.kind)?.remaining||0)-(board.objectives.find(g=>g.kind===a.piece.kind)?.remaining||0));
 for(const c of cells)walk([c.id],c.piece.kind);
 return best;
}
module.exports={bestConnection};
