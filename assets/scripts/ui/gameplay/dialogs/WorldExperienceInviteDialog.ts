import { Button } from 'cc';
import type { CommonDialogContext } from './DialogContext';
import { pendingWorldExperiences, recordWorldExperienceInvitation } from '../../../gameplay/application/WorldExperience';
import type { ExperienceWorld } from '../../../gameplay/application/WorldExperience';
import { enterWorldExperience } from '../WorldExperienceEntry';

/** One native invitation; the selected visit preserves the already-settled main run. */
export class WorldExperienceInviteDialog {
    constructor(private readonly host:CommonDialogContext){}
    show(continueAdventure:()=>void,entry:'first'|'map'='first'):void {
        const worlds=pendingWorldExperiences(this.host.app.snapshot(),this.host.preferences);
        if(!worlds.length){continueAdventure();return;}
        const en=this.host.preferences.language==='en',panel=this.host.openDialog('experience-invite',620),ui=this.host.dialogs.content;
        ui.prepare({alternate:worlds.length===1});
        this.host.dialogs.title(panel,'ExperienceInviteTitle',en?'Visit a new world':'新园免费体验');
        ui.text('InviteIntro',en?'A new adventure is waiting':'换一片风景，开启新的冒险');
        ui.text('ExperienceNote',en?'Free visit · Your adventure is saved':'免费体验一关 · 保留探险进度');
        ui.visible('ForestCard',worlds.includes('world.pet'));ui.visible('OceanCard',worlds.includes('world.ocean'));
        ui.text('ForestName',en?'Fluffwood Haven':'绒绒森境');ui.text('ForestNote',en?'Clear paths, rescue friends':'连线清路，救回伙伴');
        ui.text('OceanName',en?'Coral Dreamsea':'珊瑚幻海');ui.text('OceanNote',en?'Open channels, deliver pearls':'打通水路，送出珍珠');
        const version=this.host.modalVersion,current=()=>this.host.alive&&this.host.modalVersion===version;
        let decided=false,entering=false;
        const next=():void=>{if(decided||!current())return;decided=true;this.host.closeDialog();continueAdventure();};
        const controls=['VisitForest','VisitOcean'];
        const setEnabled=(enabled:boolean):void=>{for(const name of controls)ui.find(name).getComponent(Button)!.interactable=enabled;};
        const visit=(world:ExperienceWorld):void=>{
            if(decided||entering||!current()||!worlds.includes(world))return;
            entering=true;setEnabled(false);ui.text('ExperienceNote',en?'Preparing your visit…':'正在准备体验…');
            void enterWorldExperience(world,this.host.preferences,current).catch(error=>{
                if(!current())return;
                entering=false;setEnabled(true);ui.text('ExperienceNote',en?'Please try again, or visit later':'暂未打开，可重试或取消');
                console.warn('[WorldExperienceInvite]',error);
            });
        };
        ui.button('VisitForest',en?'Visit forest':'体验森林',()=>visit('world.pet'),'VisitForest');
        ui.button('VisitOcean',en?'Visit ocean':'体验海洋',()=>visit('world.ocean'),'VisitOcean');
        ui.button('ContinueAdventure',entry==='map'?(en?'Maybe later':'暂不体验'):(en?'Keep playing':'先继续闯关'),next,'ContinueAdventure');
        this.host.dialogs.dismiss(panel,next);
        recordWorldExperienceInvitation(this.host.preferences);
        this.host.savePreferences();
    }
}
