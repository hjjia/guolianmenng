import type { PieceKind } from '../gameplay/model/BoardState';

export interface RescueCharacterChoice { id:string; icon:string; }
const slots:readonly PieceKind[]=['red','yellow','orange','pink','purple','green','blue'];

/** Select from the authored character list, excluding the entire round's piece palette. */
export function forestRescueCharacterId(choices:readonly RescueCharacterChoice[],pieceIcons:readonly string[],slot:PieceKind):string {
    const used=new Set(pieceIcons),seen=new Set<string>();
    const candidates=choices.filter(choice=>{
        if(!choice.id||seen.has(choice.id))return false;
        seen.add(choice.id);return !!choice.icon&&!used.has(choice.icon);
    });
    const index=slots.indexOf(slot);
    if(index<0||!candidates.length)throw new Error('ForestRescueActor.prefab needs a character outside the board palette.');
    return candidates[index%candidates.length].id;
}
