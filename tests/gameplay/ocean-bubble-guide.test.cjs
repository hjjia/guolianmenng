const test=require('node:test'),assert=require('node:assert/strict');
const {oceanBubbleGuide}=require('../../temp/gameplay-tests/gameplay/mechanics/ocean/OceanBubbleGuide.js');
const {oceanLevel}=require('../../temp/gameplay-tests/gameplay/levels/ocean/OceanCampaign.js');
const {generateGardenLevel}=require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const {LevelSession}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
function fixture(){const level=oceanLevel(generateGardenLevel('chapter.ocean.intro',6),{version:8,ordinal:6,layout:0}),board=new LevelSession(level.board,73).snapshot();return{level,board,lift:board.mechanic.bubbles[0]};}
function aboard(board,lift){for(const c of board.cells)delete c.cargo;const cell=board.cells.find(c=>c.id===lift.cell);cell.piece=null;cell.cargo=board.mechanic.routes.find(r=>r.cells.includes(lift.cell)).pearl;}
test('the conch guide distinguishes charging, bringing the pearl and clearing the actual upper landing without writing',()=>{
    const {board,lift}=fixture(),initial=JSON.stringify(board);assert.equal(oceanBubbleGuide(board).phase,'charging');assert.equal(JSON.stringify(board),initial);
    board.mechanic.charges[lift.id]=lift.required;assert.equal(oceanBubbleGuide(board).phase,'bring-pearl');
    aboard(board,lift);const before=JSON.stringify(board),guide=oceanBubbleGuide(board);assert.equal(guide.phase,'clear-fish');assert.equal(guide.landing,lift.landing);assert.equal(guide.charge,lift.required);assert.equal(JSON.stringify(board),before);
    board.cells.find(c=>c.id===lift.landing).piece=null;assert.equal(oceanBubbleGuide(board).phase,'ready');
});
test('a covered or blocked landing and a closed gate get their own actionable state',()=>{
    for(const blocker of ['cover','obstacle','fixture','cargo','inactive']){
        const {board,lift}=fixture();board.mechanic.charges[lift.id]=lift.required;aboard(board,lift);const cell=board.cells.find(c=>c.id===lift.landing);
        if(blocker==='cover')cell.cover={kind:'shell',hp:2};else if(blocker==='obstacle')cell.obstacle={hp:1};else if(blocker==='inactive')cell.active=false;else cell[blocker]='blocking';
        assert.equal(oceanBubbleGuide(board).phase,blocker==='inactive'?'wait-gate':'clear-barrier');
    }
});
test('the guide retires a crossed lift and a delivered pearl, with no misleading keep-charging instruction',()=>{
    const {board,lift}=fixture();board.mechanic.charges[lift.id]=lift.required;aboard(board,lift);
    const pearl=board.cells.find(c=>c.cargo).cargo;for(const c of board.cells)delete c.cargo;
    const landing=board.cells.find(c=>c.id===lift.landing);landing.piece=null;landing.cargo=pearl;
    assert.equal(oceanBubbleGuide(board).phase,'spent');delete landing.cargo;board.mechanic.delivered.push(pearl);assert.equal(oceanBubbleGuide(board).phase,'spent');
    assert.equal(oceanBubbleGuide(board,'missing'),undefined);assert.equal(oceanBubbleGuide({...board,mechanic:undefined}),undefined);
});
test('three-light conches retain the correct remaining charge and recorded route endpoints',()=>{
    const {board,lift}=fixture();lift.required=3;board.mechanic.charges[lift.id]=2;aboard(board,lift);
    const g=oceanBubbleGuide(board,lift.id);assert.equal(g.phase,'charging');assert.equal(g.required,3);assert.equal(g.charge,2);assert.equal(g.cell,lift.cell);assert.equal(g.landing,lift.landing);
    board.mechanic.charges[lift.id]=3;assert.equal(oceanBubbleGuide(board).phase,'clear-fish');
});
test('existing charge rules count actual fish cleared by a special chain and cap at one light per action',()=>{
    const {level,board,lift}=fixture();for(const c of board.cells)if(c.piece)c.piece.kind='red';
    board.cells.find(c=>c.id==='r0c1').piece.effect='cross';const s=new LevelSession(level.board,0,board),r=s.submit(['r0c1','r0c2','r0c3']);
    assert.equal(r.accepted,true);assert.ok(r.cleared.length>=4);assert.equal(s.snapshot().mechanic.charges[lift.id],1);
    assert.equal(r.mechanicProgress.filter(p=>p.id===lift.id).length,1);
});
