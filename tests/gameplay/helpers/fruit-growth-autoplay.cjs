// A bounded player that values actual adjacent nutrients, crate access and color goals.
function growthConnection(board, adjacent) {
 const cells=board.cells.filter(c=>c.active&&c.piece),byId=new Map(cells.map(c=>[c.id,c]));
 const plants=board.mechanic?.plants||[],crates=board.cells.filter(c=>c.obstacle),edges=new Map(cells.map(c=>[c.id,cells.filter(n=>n!==c&&n.piece.kind===c.piece.kind&&adjacent(board,c.id,n.id)).map(n=>n.id)]));
 let best=null,bestScore=-Infinity,budget=3500;
 function score(path,kind){
  const queue=[...path],seen=new Set();
  for(let i=0;i<queue.length;i++){
   const c=byId.get(queue[i]);if(!c||seen.has(c.id))continue;seen.add(c.id);
   const e=c.piece.effect;if(!e)continue;
   for(const n of cells){const r=Math.abs(n.row-c.row),col=Math.abs(n.col-c.col);if(e==='horizontal'?r===0:e==='vertical'?col===0:e==='cross'?r===0||col===0:r+col<=2)queue.push(n.id);}
  }
  const cleared=Array.from(seen).map(id=>byId.get(id));
  let value=path.length+Math.min(board.objectives.find(g=>g.kind===kind)?.remaining||0,path.length)*2+(path.length>=6?5:0)+cleared.length*.4;
  for(const p of plants){if(p.mature)continue;const a=board.cells.find(c=>c.id===p.cell),gain=cleared.filter(c=>c.piece.kind===p.nutrient&&Math.abs(c.row-a.row)+Math.abs(c.col-a.col)===1).length;
   value+=Math.min(p.required-p.progress,gain)*18+(p.progress+gain>=p.required?20:0);
  }
  for(const c of crates)if(cleared.some(n=>Math.abs(c.row-n.row)+Math.abs(c.col-n.col)===1))value+=c.obstacle.hp===1?14:9;
  for(const c of cleared)if(c.cover)value+=c.cover.hp===1?15:9;
  return value;
 }
 function walk(path,kind){if(--budget<0)return;if(path.length>=3){const v=score(path,kind);if(v>bestScore){bestScore=v;best=[...path];}}if(path.length===10)return;for(const id of edges.get(path[path.length-1]))if(!path.includes(id))walk([...path,id],kind);}
 cells.sort((a,b)=>{
  const priority=c=>plants.filter(p=>!p.mature&&p.nutrient===c.piece.kind).reduce((n,p)=>n+p.required-p.progress,0)+(board.objectives.find(g=>g.kind===c.piece.kind)?.remaining||0)*.2;
  return priority(b)-priority(a);
 });
 for(const c of cells)walk([c.id],c.piece.kind);
 return best;
}
module.exports={growthConnection};
