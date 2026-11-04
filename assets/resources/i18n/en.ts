import { gameBrand } from '../../scripts/shared/gameBrand';

const win = window as any;

export const languages = {
    // write your key value pairs here
    "login": {
        "noAccount": "No account found. Please create one.",
        "timeout": "Loading timed out. Please try again.",
        "healthyGamingNotice": "PLAY RESPONSIBLY\nProtect your account and beware of scams.\nTake breaks and enjoy games in moderation."
    },

    "common": {
        "version": "Version %{version}",
        "startNow": "Start Now",
        "playAgain": "Play Again",
        "claim": "Claim",
        "close": "Close",
        "welcomeBack": "Welcome Back",
        "offlineEarnings": "Here are your offline rewards!",
        "claimTriple": "Claim x3",
        "unlockProp": "New Booster"
    },

    "sign": {
        "double rewards": "Double Reward",
        "day%{value}": "Day %{value}",
    },

    "fight": {
        "fightStartAdAsk": "Watch an ad to get two random boosters?",
        "fightOverAdAsk": "Out of moves! Watch an ad to get 5 more?",
        "highest": "Best: ",
        "propExceedMaxTimes": "You have reached this booster's limit for the level.",
        "propNoEnough": "You are out of this booster.",
        "needCollect": "Still needed",
    },

    "lottery": {
        "lotteryNotEnoughGetLotteries": "Not enough tickets. Use the button below to get more.",
        "noChargePleaseWait": "Coming soon",
        "waitForLoadingAds": "Ads loading...",
        "still%{value}winLottery": "<color=#ffffff><color=#7dd5ff>%{value}</color> ticket chances left</color>",
    },

    "pve": {
        "cannotSkipLastLevel": "Complete the previous level first.",
        "highest": "Highest",
        "unLockProp": "New booster unlocked!",
    },

    "task": {
        "notExist": "Task not found",
        "succeed": "Reward claimed",
        "fail": "Task not complete",
    },
    "prop": {
        "prop": "Boosters",
        "lackGold": "Not enough coins",
        "hammer": "Hammer",
        "magic": "Magic Wand",
        "refresh": "Shuffle",
        "infinite": "Unlimited Moves",
        "get": "Get %{name} x%{num}"
    },

    "table_prop": {
        "锤子": "Hammer",
        "魔法棒": "Magic Wand",
        "刷新": "Shuffle",
        "无限": "Unlimited Moves",
        "消除选择的1个棋子，每局限用3个": "Remove one selected tile. Up to 3 uses per level.",
        "赋予选择的1个棋子直线特效，每局限用1个": "Add a line clear to one selected tile. Once per level.",
        "重新排列游戏区内所有棋子，每局限用3次": "Shuffle all tiles. Up to 3 uses per level.",
        "使用后本关不再限制游戏步数,每局限用1个": "Remove the move limit for this level. Once per level.",
    },

    "props": {
        "1": { "name": "Hammer", "desc": `Remove one selected ${gameBrand.locales.en.pieceName} tile. Up to 3 uses per level.` },
        "2": { "name": "Magic Wand", "desc": `Add a line clear to one selected ${gameBrand.locales.en.pieceName} tile. Once per level.` },
        "3": { "name": "Shuffle", "desc": `Shuffle all ${gameBrand.locales.en.pieceName} tiles. Up to 3 uses per level.` },
        "4": { "name": "Unlimited Moves", "desc": "Remove the move limit for this level. Once per level." }
    },

    "rank": {
        "shareTitle": gameBrand.locales.en.shareTitle,
    },

    "onlineReward": {
        "receive": "Claim",
        "completed": "All claimed today"
    },

    "shop": {
        "receive": "Claim"
    },
};

if (!win.languages) {
    win.languages = {};
}

// if (!win.languages.en) {
win.languages.en = languages;
// }
