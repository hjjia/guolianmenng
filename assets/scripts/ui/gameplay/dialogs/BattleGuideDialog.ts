import type { BattleDialogContext } from './DialogContext';

/** First battle only. All diagrams, spacing and typography live in DialogBattleGuide.prefab. */
export class BattleGuideDialog {
    constructor(private readonly host: BattleDialogContext) { }
    show(continueBattle: () => void): void {
        const panel = this.host.openDialog('guide', 900), ui = this.host.dialogs.content;
        this.host.dialogs.title(panel, 'BattleGuideTitle', this.host.t('battleGuideTitle'));
        for (const [node, key] of [
            ['GuideLead', 'battleGuideLead'], ['DragTitle', 'battleGuideDrag'], ['DragNote', 'battleGuideDragNote'],
            ['ReleaseTitle', 'battleGuideRelease'], ['ReleaseNote', 'battleGuideReleaseNote'],
            ['GoalsTitle', 'battleGuideGoals'], ['GoalsNote', 'battleGuideGoalsNote'],
        ] as const) ui.text(node, this.host.t(key));
        let dismissed = false;
        const dismiss = (): void => {
            if (dismissed || this.host.busy || this.host.dialogs.kind !== 'guide') return;
            dismissed = true;
            this.host.preferences.battleGuideSeen = true;
            this.host.savePreferences();
            this.host.closeDialog();
            continueBattle();
        };
        ui.button('GotIt', this.host.t('battleGuideAction'), dismiss, 'DismissBattleGuide');
        this.host.dialogs.dismiss(panel, dismiss);
    }
}
