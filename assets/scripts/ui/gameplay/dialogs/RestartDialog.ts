import type { BattleDialogContext } from './DialogContext';
export class RestartDialog {
    constructor(private readonly host: BattleDialogContext) { }
    show(): void {
        const panel = this.host.openDialog('restart', 400, 'restart'), ui = this.host.dialogs.content;
        this.host.dialogs.title(panel, 'RestartTitle', this.host.t('restartShort'));
        this.host.dialogs.dismiss(panel, () => this.host.openPause());
        ui.text('LevelName', `${this.host.t('level', { n: this.host.level.order })} · ${this.host.level.title[this.host.preferences.language]}`);
        ui.text('RestartNote', this.host.t('restartNote'));
        ui.button('Cancel', this.host.t('cancel'), () => this.host.openPause(), 'CancelRestart');
        ui.button('Confirm', this.host.t('restartShort'), () => { void this.host.startLevel(this.host.level.id); }, 'ConfirmRestart');
    }
}
