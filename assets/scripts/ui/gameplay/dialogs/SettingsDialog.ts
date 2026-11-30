import { gardenDistrict, districtClears, journeyExperience, gardenFrontier } from '../../../gameplay/levels/WorldCatalog';
import { touchHaptics } from '../../../gameplay/platform/TouchHaptics';
import type { CommonDialogContext } from './DialogContext';
export class SettingsDialog {
    constructor(private readonly host: CommonDialogContext) { }
    show(): void {
        if (this.host.busy || !this.host.app) return;
        const inGame = this.host.location === 'game';
        const panel = this.host.openDialog('pause', inGame ? 670 : 580, inGame ? 'settings-battle' : 'settings-map'), ui = this.host.dialogs.content;
        ui.prepare({ alternate: inGame, sound: this.host.preferences.sound });
        this.host.dialogs.title(panel, 'PauseTitle', this.host.t('settings'));
        const resume = (): void => {
            if (inGame && this.host.app.settlement()) this.host.battle!.showResult();
            else this.host.closeDialog();
        };
        this.host.dialogs.dismiss(panel, resume);
        ui.text('SoundRowCaption', this.host.t('soundLabel'));
        ui.text('VibrationRowCaption', this.host.t('vibrationLabel'));
        ui.toggle('VibrationToggle', this.host.preferences.vibration);
        ui.text('LanguageRowCaption', this.host.t('languageLabel'));
        ui.text('JourneyRowCaption', this.host.t('personalJourney'));
        ui.text('LanguageRowValue', this.host.t('languageValue') + ' >');
        ui.text('JourneyRowValue', `Lv.${journeyExperience(this.host.app.snapshot().character.experience).level} >`);
        ui.on('Toggle', () => {
            this.host.preferences.sound = !this.host.preferences.sound;
            this.host.setSound(this.host.preferences.sound); this.host.savePreferences(); this.host.openPause();
        }, 'SoundToggle');
        ui.on('VibrationToggle', () => {
            const previous = this.host.preferences.vibration;
            this.host.preferences.vibration = !previous;
            if (!this.host.savePreferences()) {
                this.host.preferences.vibration = previous;
                this.host.message(this.host.t('preferenceSaveFailed'));
            } else {
                touchHaptics.pulse(this.host.preferences.vibration, (accepted, error) => {
                    if (accepted) console.info('[TouchHaptics] 试震接口已响应');
                    else console.warn('[TouchHaptics] 试震失败', error);
                });
            }
            this.host.openPause();
        }, 'VibrationToggle');
        ui.on('LanguageRowValueControl', () => {
            this.host.preferences.language = this.host.preferences.language === 'zh' ? 'en' : 'zh';
            this.host.savePreferences(); this.host.refreshView(); this.host.openPause();
        }, 'LanguageToggle');
        ui.on('JourneyRowValueControl', () => this.host.showProfile(() => this.host.openPause()), 'JourneyProfile');
        ui.button(inGame ? 'Resume' : 'PrimaryAction', this.host.t(inGame ? 'resume' : 'profileBack'), resume, 'ResumeGame');
        if (inGame) {
            const district = gardenDistrict(this.host.level.chapterId);
            ui.text('LevelNote', `${this.host.t('level', { n: this.host.level.order })} · ${this.host.level.title[this.host.preferences.language]}`);
            ui.text('DistrictProgress', this.host.preferences.language==='en'?`${gardenFrontier(district.id,this.host.app.snapshot().levels)-1} levels cleared · Keep exploring`:`已通关 ${gardenFrontier(district.id,this.host.app.snapshot().levels)-1} 关 · 持续探索`);
            ui.button('Restart', this.host.t('restart'), () => this.host.battle!.confirmRestart(), 'RestartButton');
            ui.button('ReturnMap', this.host.t('returnMap'), () => { void this.host.returnToMap(); }, 'ReturnToMap');
        }
    }
}
