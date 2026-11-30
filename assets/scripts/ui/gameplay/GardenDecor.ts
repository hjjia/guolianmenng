import { drawFence, drawShell, drawBramble } from './mechanics/BoardMechanicArt';
import { instantiateIceCover } from './IceCoverView';
import { Mask, Node, SpriteFrame, UITransform } from 'cc';
import { BoardState } from '../../gameplay/model/BoardState';
import { GameplayTheme, GameplayUIArt } from './GameplayAssets';
import { color, picture, roundRect, deviceGlyph, uiNode } from './GameUI';
import { isEditorUI } from './EditorUI';
import { mechanicPresentation } from './mechanics/GardenMechanicPresentation';

/** Engine clipping only: the source illustration stays unchanged and keeps its proportions. */
export function scenicWindow(name:string,parent:Node,frame:SpriteFrame,width:number,height:number,x:number,y:number,tier=0,wash=0):Node{
    const root=uiNode(name,parent,width,height,x,y);
    if(isEditorUI(root)){const box=root.getComponent(UITransform)!;width=box.width;height=box.height;}
    (root.getComponent(Mask)||root.addComponent(Mask)).type=Mask.Type.GRAPHICS_RECT;
    const scale=Math.max(width/frame.originalSize.width,height/frame.originalSize.height),imageHeight=frame.originalSize.height*scale;
    const scenery=picture('Scenery',root,frame,frame.originalSize.width*scale,imageHeight,0,0);
    scenery.node.getComponent(UITransform)!.setContentSize(frame.originalSize.width*scale,imageHeight);
    if(wash)roundRect(uiNode('SoftLight',root,width,height),width,height,'#FFF6D3',0,wash);
    return root;
}
export function terrainDiorama(parent:Node,board:BoardState,art:GameplayUIArt,theme:GameplayTheme,
    x:number,y:number,size:number,openFuture=false):Node{
    const root=uiNode('TerrainDiorama',parent,size,size,x,y),step=size/Math.max(board.rows,board.cols);
    const presentation = mechanicPresentation(board.mechanic?.kind);
    const placeNative = (node: Node, name: string, x: number, y: number) => {
        const width = node.getComponent(UITransform)!.width;
        node.name = name; node.setPosition(x, y);
        node.setScale(node.scale.x * step / width, node.scale.y * step / width, node.scale.z);
    };
    for(const cell of board.cells){
        const region = presentation?.region(board, cell.id, theme, art);
        const future=board.bridge.cells.includes(cell.id)||!!region,active=cell.active||(openFuture&&future);
        const atX=(cell.col-(board.cols-1)/2)*step,atY=(cell.row-(board.rows-1)/2)*step;
        if (!active) {
            const authored = presentation?.instantiateInactiveTerrain?.(root, board, cell.id, art);
            if (authored) { placeNative(authored, 'Gap_' + cell.id, atX, atY); continue; }
            if (!future) continue;
        }
        if(active){
            if (presentation?.terrainUnderFixtures || !(cell.fixture && (board.mechanic?.kind === 'forest-rescue' || board.mechanic?.kind === 'ocean-delivery'))) {
                const authored = presentation?.instantiateTerrain?.(root, board, cell.id, art);
                if (authored) placeNative(authored, 'Ground_' + cell.id, atX, atY);
                else {
                    const frame = presentation?.terrainFrame?.(board,cell.id,art)||art.cell;
                    const tile = picture('Ground_'+cell.id,root,frame,step*.94,step*.94,atX,atY);
                    tile.customMaterial = presentation?.terrainMaterial?.(board,cell.id,art)||null;
                    const transform = presentation?.terrainTransform?.(board,cell.id);
                    if(transform){tile.node.angle=transform.angle;tile.node.setScale(transform.mirrorX?-1:1,1,1);}
                }
            }
            const visual = (name:string) => { const node=uiNode(name,root,100,100,atX,atY);node.setScale(step/100,step/100,1);return node; };
            if(cell.fixture&&presentation)presentation.renderFixture(visual('Fixture_'+cell.fixture),board,cell.fixture,theme,art);
            else if(cell.cargo&&presentation?.renderCargo)presentation.renderCargo(visual('Cargo_'+cell.cargo),art);
            else if(cell.obstacle?.kind==='rock') {
                const node = presentation?.instantiateObstacle?.(root,board,cell.id,art);
                if (!node) throw Error('Missing native forest rock template.');
                placeNative(node,'Rock_'+cell.id,atX,atY);
            }
            else if(cell.obstacle?.kind==='fence'){if(art.forestFenceOne)picture('Fence_'+cell.id,root,cell.obstacle.hp===2?art.forestFenceTwo!:art.forestFenceOne,step*.94,step*.94,atX,atY);else drawFence(visual('Fence_'+cell.id),cell.obstacle.hp);}
            else if(cell.obstacle)picture('Crate_'+cell.id,root,presentation?.obstacleFrame?.(board,cell.id,art)||(cell.obstacle.hp===2?art.crateReinforced:art.crate),step*.94,step*.94,atX,atY);
            else if(cell.piece){
                const authored = presentation?.pieceSize?.(art,board,cell.id), fallback = step*1.03*(presentation?.pieceScale?.(board,cell.id)||1);
                picture('Fruit_'+cell.id,root,theme.pieces[cell.piece.kind].normal,authored?authored.width*step/100:fallback,authored?authored.height*step/100:fallback,atX,atY);
            }
            else if(future)deviceGlyph(root,atX,atY,step*.65);
            const authoredCover = cell.cover && presentation?.instantiateCover?.(root, board, cell.id, art);
            if (authoredCover) placeNative(authoredCover, 'Cover_' + cell.id, atX, atY);
            else if(cell.cover?.kind==='bramble'){if(!art.forestGrassOne)drawBramble(visual('Grass_'+cell.id),cell.cover.hp);}
            else if(cell.cover?.kind==='shell'){const frame=presentation?.coverFrame?.(board,cell.id,art);if(frame)picture('Shell_'+cell.id,root,frame,step*.96,step*.96,atX,atY);else drawShell(visual('Shell_'+cell.id),cell.cover.hp);}
            else if(cell.cover){
                const ice=instantiateIceCover(art.iceCover,root,cell.cover.hp),width=ice.getComponent(UITransform)!.width;
                ice.name='Ice_'+cell.id;ice.setPosition(atX,atY);ice.setScale(ice.scale.x*step/width,ice.scale.y*step/width,ice.scale.z);
            }
            if(presentation?.decorations?.(board).includes(cell.id))presentation.renderDecoration?.(visual('Trail_'+cell.id),board,cell.id,art);
        }else{
            const tile=uiNode('Sprout_'+cell.id,root,step*.84,step*.84,atX,atY);
            roundRect(tile,step*.84,step*.84,art.presentation.future,step*.15,210,region?.color||art.presentation.energy);
            if(region)picture('RequiredFruit',tile,region.icon,step*.55);
            else deviceGlyph(tile,0,0,step*.65);
        }
    }
    return root;
}
