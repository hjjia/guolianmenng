import { _decorator, Component, Label, Node, Sprite, SpriteFrame } from 'cc';
import { AudioManager } from '../../frameworks/audioManager';
import { uiManager } from '../../frameworks/uiManager';
import { constants } from '../../shared/constants';
import { clientEvent } from '../../frameworks/clientEvent';
import * as i18n from '../../../../extensions/i18n/assets/LanguageData';
const { ccclass, property } = _decorator;

@ccclass('Setting')
export class Setting extends Component {
    @property
    public versionLabel: Label = null!;
    @property
    public ndMusicOpen: Node = null!;
    @property
    public ndMusicClose: Node = null!;
    @property
    public ndSoundOpen: Node = null!;
    @property
    public ndSoundClose: Node = null!;
    @property
    public spMusicIcon: Sprite = null!;
    @property
    public spSoundIcon: Sprite = null!;
    @property
    public sfMusicOn: SpriteFrame = null!;
    @property
    public sfMusicOff: SpriteFrame = null!;
    @property
    public sfSoundOn: SpriteFrame = null!;
    @property
    public sfSoundOff: SpriteFrame = null!;

    show() {
        this.node.active = true;
        let isMusicOpen = AudioManager.instance.getAudioSetting(true);
        let isSoundOpen = AudioManager.instance.getAudioSetting(false);
        this.ndMusicOpen.active = !isMusicOpen;
        this.ndMusicClose.active = isMusicOpen;
        this.ndSoundOpen.active = !isSoundOpen;
        this.ndSoundClose.active = isSoundOpen;
        if (this.versionLabel) this.versionLabel.string = i18n.t('common.version', { version: constants.VERSION });
        this.spMusicIcon.spriteFrame = this.ndMusicOpen.active === true ? this.sfMusicOff : this.sfMusicOn;
        this.spSoundIcon.spriteFrame = this.ndSoundOpen.active === true ? this.sfSoundOff : this.sfSoundOn;
    }

    onBtnMusicOpenClick() {
        AudioManager.instance.openMusic();
        this.show();
    }

    onBtnMusicCloseClick() {
        AudioManager.instance.closeMusic();
        this.show();
    }

    onBtnSoundOpenClick() {
        AudioManager.instance.openSound();
        this.show();
    }

    onBtnSoundCloseClick() {
        AudioManager.instance.closeSound();
        this.show();
    }

    onBtnCloseClick() {
        uiManager.instance.hideDialog('dialog/setting');
    }

    onBtnChineseClick() {
        i18n.setLanguage('zh');
        clientEvent.dispatchEvent('languageChanged');
        this.show();
    }

    onBtnEnglishClick() {
        i18n.setLanguage('en');
        clientEvent.dispatchEvent('languageChanged');
        this.show();
    }

}
