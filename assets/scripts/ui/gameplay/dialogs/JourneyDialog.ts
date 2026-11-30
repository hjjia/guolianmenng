import { currentRunInfo } from '../../../gameplay/application/DeferredBattle';
import { recommendedLevel } from '../../../gameplay/levels/LocalLevelCatalog';
import { GARDEN_WORLDS, gardenWorld, worldIsOpen, journeyExperience } from '../../../gameplay/levels/WorldCatalog';
import type { CommonDialogContext } from './DialogContext';
import { Button, Label, Sprite } from 'cc';
import { applyProfileBackground } from '../GrowthAppearance';
export class JourneyDialog {
    constructor(private readonly host: CommonDialogContext) { }
    show(back: () => void = () => this.host.closeDialog()): void {
        const panel = this.host.openDialog('profile', 740), ui = this.host.dialogs.content;
        const profile = this.host.app.snapshot(), xp = journeyExperience(profile.character.experience);
        ui.prepare({ progress: xp.progress });
        this.host.dialogs.title(panel, 'ProfileTitle', this.host.t('profileTitle'));
        this.host.dialogs.dismiss(panel, back);
        ui.text('ExplorerLevel', this.host.t('explorerLevel', { n: xp.level }));
        ui.text('TotalExperienceCaption', this.host.t('totalExperience')); ui.text('TotalExperienceValue', profile.character.experience);
        ui.text('NextExperienceCaption', this.host.t('nextExperience', { level: xp.level + 1 })); ui.text('NextExperienceValue', xp.needed - xp.earned);
        ui.text('ExperienceCaption', `${xp.earned} / ${xp.needed}`);
        ui.text('ClearedCaption', this.host.t('exploredLevels')); ui.text('ClearedValue', Object.keys(profile.levels).length);
        ui.text('StarsCaption', this.host.t('earnedStars')); ui.text('StarsValue', Object.values(profile.levels).reduce((n, item) => n + item.bestStars, 0));
        ui.text('GardensCaption', this.host.t('openedGardens')); ui.text('GardensValue', GARDEN_WORLDS.filter(world => worldIsOpen(world, profile)).length);
        const next = recommendedLevel(profile.levels, id => this.host.app.canEnter(id), currentRunInfo(profile)?.context.levelId, currentRunInfo(profile)?.board.status==='ready',profile);
        ui.text('DestinationCaption', this.host.t('journeyNext', { name: gardenWorld(next.worldId).name[this.host.preferences.language] }));
        applyProfileBackground(ui.find('DestinationScenery').getComponent(Sprite),this.host.preferences.profileBackground);
        ui.button('Back', this.host.t('profileBack'), back, 'CloseProfile');
        ui.text('ClearLocalData', this.host.t('resetProgress'));
        ui.on('ClearLocalData', () => this.confirmResetProgress(back));
    }
    confirmResetProgress(back: () => void, failed = false): void {
        const panel = this.host.openDialog('reset', 510), ui = this.host.dialogs.content;
        ui.prepare({ alternate: failed });
        this.host.dialogs.title(panel, 'ResetTitle', this.host.t('resetTitle'));
        ui.text('ResetNote', this.host.t('resetNote'));
        ui.text('ResetHint', this.host.preferences.language === 'en' ? 'Connected accounts need a network connection.' : '已连接账号时，请保持网络畅通。');
        ui.text('ResetError', failed ? this.host.t('resetFailed') : '');
        const revision = this.host.modalVersion;
        let clearing = false;
        const cancel = (): void => { if (!clearing) this.show(back); };
        ui.button('Cancel', this.host.t('cancel'), cancel, 'CancelReset');
        ui.button('Confirm', this.host.t('confirmReset'), async () => {
            if (this.host.busy || clearing) return;
            clearing = true;
            ui.find('Cancel').getComponent(Button)!.interactable = false;
            ui.find('Confirm').getComponent(Button)!.interactable = false;
            ui.find('Confirm').getComponentInChildren(Label)!.string = this.host.t('clearingCache');
            try { await this.host.resetLocalProgress(); }
            catch { if (this.host.alive && this.host.modalVersion === revision) this.confirmResetProgress(back, true); }
        }, 'ConfirmClearData');
        this.host.dialogs.dismiss(panel, cancel);
    }
}
