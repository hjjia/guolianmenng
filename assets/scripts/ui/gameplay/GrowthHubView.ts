import { Node } from 'cc';
import { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { COLLECTION_AVATARS, REGIONAL_MATERIALS, REGIONAL_CRAFT_COINS, REGIONAL_RECIPE_UNITS, GROWTH_WORLDS, craftedForWorld, growthWorldName } from '../../gameplay/application/GrowthCatalog';
import type { GrowthWorld } from '../../gameplay/application/GrowthCatalog';
import { MATERIALS, materialBalance, avatarOwned } from '../../gameplay/application/GardenWorkshop';
import { SHOP_OFFERS, SIGN_IN_REWARDS, SPIN_PRIZES, SPIN_POOL_VERSION, DAILY_QUESTS } from '../../gameplay/application/FeatureEconomy';
import type { Reward } from '../../gameplay/application/FeatureEconomy';
import type { AdventurePreferences } from './controllers/AdventurePreferences';
import { GrowthBindings } from './GrowthBindings';
import { GrowthEditorView } from './GrowthEditorView';
import { materialArtId, avatarArtId } from './GrowthAssets';
import type { HubState } from './GrowthHubState';
import { ShopCatalogView } from './ShopCatalogView';
import { CampHomeView } from './CampHomeView';
import { CampGardenView } from './CampGardenView';
import { SharedPageHeaderView } from './SharedPageHeaderView';
import { ownedGrowthItems, filterGrowthItems, compactItemQuantity, signDayClaimed } from './GrowthInventoryData';
export const HUB_TITLES={supply:'旅途商店',workshop:'合成工坊',collection:'旅途收藏',backpack:'我的背包',camp:'旅人营地',services:'营地日常',wheel:'幸运花轮',quests:'每日任务',commissions:'采集委托',gifts:'旅途礼物',milestones:'旅途纪念'} as const;
export const shopPage=(page:string):boolean=>['supply','workshop','collection'].includes(page);
export interface GrowthViewHost {app:LocalPlaySession;state:HubState;preferences:AdventurePreferences;act(action:string,arg?:string):void;busy:boolean;backCaption:string;sceneName:string;}
export const rewardCaption=(r:Reward):string=>Object.entries(r).map(([id,n])=>({coins:'金币',hint:'提示',hammer:'锤子',shuffle:'重排',spinTickets:'花轮券'}[id]||id)+'×'+n).join(' · ');
const sectorAngle = 360 / SPIN_PRIZES.length;

/** Bind saved data and actions to authored nodes. This class owns no geometry or visual style. */
export class GrowthHubView {
    constructor(readonly b:GrowthBindings,readonly host:GrowthViewHost,readonly editor:GrowthEditorView){}
    private act(action:string,arg?:string):()=>void{return()=>this.host.act(action,arg);}
    private get s(){return this.host.state;}
    private get app(){return this.host.app;}
    inventoryRows(){return ownedGrowthItems(this.app.snapshot(),this.host.preferences);}
    chrome(root:Node):void {
        const head=this.editor.pageHeader || this.b.find(root,'Header'),nav=this.editor.pageNavigation || this.b.find(root,'GlobalNavigation');
        head.active = this.s.page !== 'camp' && !this.editor.overlayPageKeys.includes(this.s.page);
        nav.active=true;
        this.b.button(head,'Return',this.editor.showFullBackCaption ? this.host.backCaption : undefined,this.act('back'));
        const shared=head.getComponent(SharedPageHeaderView)||head.getComponentInChildren(SharedPageHeaderView),life=this.app.staminaStatus();
        this.b.button(head,'Stamina',shared?undefined:life.lives+'/'+life.maximum,this.act('stamina'));
        if(shared)shared.render(HUB_TITLES[this.s.page],this.app.snapshot().wallet.coins,life.lives,life.maximum);
        else{this.b.text(head,'Coins',this.app.snapshot().wallet.coins);this.b.text(head,'PageTitle',HUB_TITLES[this.s.page]);}
        for(const id of ['supply','camp','backpack','world']){
            const n=this.b.find(nav,'Nav_'+id),active=id===this.s.page||id==='camp'&&(this.host.sceneName==='Camp'||['workshop','collection'].includes(this.s.page));
            this.b.selected(nav,'Nav_'+id,active);this.b.button(nav,'Nav_'+id,undefined,this.act(id==='backpack'&&this.host.sceneName==='Shop'?'open-backpack':'nav',id));
        }
    }
    private worlds(root:Node):void {for(const world of GROWTH_WORLDS){const node=this.b.find(root,'World_'+world);this.b.selected(root,'World_'+world,world===this.s.world);this.b.button(root,'World_'+world,growthWorldName(world),this.act('world',world));}}
    private target(root:Node):void {
        const p=this.app.snapshot(),a=COLLECTION_AVATARS.find(a=>a.id===p.growth?.target);this.b.active(root,'CollectionTarget',!!a);if(!a)return;
        this.b.image(root,'CollectionTargetAvatar',a.art);this.b.text(root,'CollectionTargetName','收藏目标 · '+a.name);this.b.text(root,'CollectionTargetProgress',materialBalance(p,craftedForWorld(a.world))+'/'+a.cost);this.b.progress(root,'CollectionTargetBar',materialBalance(p,craftedForWorld(a.world))/a.cost);this.b.button(root,'OpenTarget',undefined,this.act('target'));
    }
    supply(root:Node):void {
        const view=(root.getComponent(ShopCatalogView)||root.getComponentInChildren(ShopCatalogView))!;
        const profile=this.app.snapshot(),life=this.app.staminaStatus(),status=this.app.growthStatus(this.s.world),garden=this.app.campGardenStatus();
        const category=view.data.categories.some(c=>c.id===this.s.shopCategory)?this.s.shopCategory!:view.data.categories[0].id;
        this.s.shopCategory=category;
        const world=this.s.shopWorld==='all'||GROWTH_WORLDS.includes(this.s.shopWorld as typeof this.s.world)?this.s.shopWorld!:'all';
        this.s.shopWorld=world;
        const rows=view.data.products.filter(p=>p.categoryId===category&&(category!=='avatars'||world==='all'||p.world===world)).map(p=>{
            const offer=SHOP_OFFERS.find(o=>o.id===p.id),avatar=COLLECTION_AVATARS.find(a=>a.id===p.id),cosmetic=status.cosmetics.find(c=>c.id===p.id);
            const owned=avatar?avatarOwned(profile,avatar.id):!!cosmetic?.owned;
            let price=offer?{currency:'coins',amount:offer.coins,icon:'CU-01',name:'金币'}:avatar?{currency:avatar.world,amount:avatar.cost,icon:materialArtId(craftedForWorld(avatar.world)),name:MATERIALS.find(m=>m.id===craftedForWorld(avatar.world))!.name.zh}:cosmetic?{currency:'coins',amount:cosmetic.coins,icon:'CU-01',name:'金币'}:undefined;
            let summary=p.kind==='tool'?'已有 '+profile.inventory[p.id.split('.')[0] as 'hint']+' 个':offer?rewardCaption(offer.reward):p.summary;
            let button:string|undefined,disabled=false;
            const planting=garden.products.find(row=>row.id===p.id);
            if(planting){price={currency:'coins',amount:planting.coins,icon:'CU-01',name:'金币'};summary=planting.available?'已有 '+planting.owned:planting.hint;if(!planting.available)button='解锁条件';}
            if(p.id==='stamina.coin'){price={currency:'coins',amount:status.coinStamina.price,icon:'CU-01',name:'金币'};summary='今日可购 '+status.coinStamina.remaining+' 次';disabled=life.lives>=life.maximum||!status.coinStamina.remaining;button=life.lives>=life.maximum?'体力已满':!status.coinStamina.remaining?'今日已用完':undefined;}
            if(p.id==='stamina.video'){summary='今日剩余 '+life.adRemaining+' 次';disabled=life.lives>=life.maximum||!life.adRemaining;button=life.lives>=life.maximum?'体力已满':!life.adRemaining?'今日已用完':'看视频';}
            return {...p,title:planting?.name||avatar?.name||cosmetic?.name||p.title,icon:avatar?.art||cosmetic?.art||p.icon,price,summary,button,disabled,owned,emblems:p.kind==='bundle'&&offer?Object.keys(offer.reward).map(materialArtId):[],permanent:!!(avatar||cosmetic),amount:planting?.amount||(['tool','bundle','stamina'].includes(p.kind)?p.amount:0)};
        });
        view.bind(this.b,category,world,rows,id=>this.host.act('shop-category',id),id=>this.host.act('shop-world',id),id=>this.host.act('shop-product',id));
        view.renderStamina(life.lives,life.maximum,life.recoveryMs);
    }
    workshop(root:Node):void {
        this.worlds(root);this.target(root);
        const status=this.app.growthStatus(this.s.world),unit=REGIONAL_RECIPE_UNITS[this.s.recipe],product=MATERIALS.find(m=>m.id===status.crafted)!.name.zh;
        this.b.image(root,'CraftOutput',materialArtId(status.crafted));this.b.text(root,'CraftOutputName',product);this.b.text(root,'CraftOutputOwned','已拥有 '+status.balance+' 枚');this.b.text(root,'CraftOutputCount','×'+this.s.quantity);
        this.b.text(root,'CraftOverline',growthWorldName(this.s.world)+'手作 · 永久收藏的起点');
        this.b.list(root,'Ingredients',status.materials,(n,m)=>{if(!m)return;const selected=this.s.inputs.includes(m.id);this.b.image(n,'Icon',m.art);this.b.active(n,'Selected',selected);this.b.text(n,'Name',m.name);this.b.text(n,'Count',m.balance+' / '+(selected?unit*this.s.quantity:0));this.b.text(n,'SourceCaption',selected?'去收集 ›':'选择原料');this.b.button(n,n.name,undefined,this.act('ingredient',m.id),true,'Ingredient_'+m.id);});
        for(const number of [1,2,3]){this.b.selected(root,'Recipe_'+number,this.s.recipe===number);this.b.button(root,'Recipe_'+number,['','单园配方','双园配方','三园配方'][number],this.act('recipe',String(number)));}
        this.b.text(root,'RecipeDescription',['','一种原料','两种原料各','三种原料各'][this.s.recipe]+unit+'份 → 1枚'+product);
        this.b.text(root,'WorkshopAccess',status.unlocked?'材料与金币在确认后消耗':'不同主线关 '+status.clears+'/20 后开放');
        this.b.text(root,'CraftQuantity',this.s.quantity);this.b.text(root,'CraftFee',this.s.quantity*REGIONAL_CRAFT_COINS);this.b.text(root,'CraftSummary',product+' ×'+this.s.quantity+' · 加工费 '+this.s.quantity*REGIONAL_CRAFT_COINS+'金币');
        this.b.button(root,'CraftMinus','−',this.act('quantity','-1'),this.s.quantity>1);this.b.button(root,'CraftPlus','＋',this.act('quantity','1'),this.s.quantity<5);this.b.button(root,'Craft',status.unlocked?'开始合成':'20关后开放',this.act('craft'),status.unlocked&&!this.host.busy);
    }
    collection(root:Node):void {
        const avatars=this.s.collectionTab==='avatars';this.b.active(root,'WorldTabs',avatars||this.s.collectionTab==='backgrounds');this.worlds(root);
        for(const [id,name]of [['avatars','头像'],['frames','头像框'],['backgrounds','背景']]){this.b.selected(root,'CollectionTab_'+id,this.s.collectionTab===id);this.b.button(root,'CollectionTab_'+id,name,this.act('collection-tab',id));}
        const profile=this.app.snapshot(),status=this.app.growthStatus(this.s.world),suffix=this.s.world==='world.pet'?'pet':this.s.world==='world.ocean'?'ocean':'fruit';
        const rows:{id:string;name:string;art:string;owned:boolean;equipped:boolean;cost:number;kind:string;world:GrowthWorld}[]=avatars?COLLECTION_AVATARS.filter(a=>a.world===this.s.world).map(a=>({id:a.id,name:a.name,art:a.art,owned:avatarOwned(profile,a.id),equipped:this.host.preferences.avatar===a.id,cost:a.cost,kind:'avatar',world:a.world})):status.cosmetics.filter(c=>this.s.collectionTab==='frames'?c.kind==='frame':c.kind==='background'&&(c.coins>0||c.id==='background.'+suffix)).map(c=>({id:c.id,name:c.name,art:c.art,owned:c.owned,equipped:this.host.preferences.avatarFrame===c.id||this.host.preferences.profileBackground===c.id,cost:c.coins,kind:c.kind,world:this.s.world}));
        this.b.text(root,'CollectionSummary','已收藏 '+rows.filter(r=>r.owned).length+' / '+rows.length);this.b.button(root,'OwnedCollection',undefined,this.act('owned-collection'));
        this.b.list(root,'Collections',rows,(n,row)=>{if(!row)return;this.b.thumbnail(this.b.find(n,'Icon'),row.art);this.b.text(n,'Name',row.name);this.b.text(n,'Kind',avatars?'永久头像':row.kind==='frame'?'永久头像框':'永久风景');const statusIcon=this.b.optional(n,'StatusIcon');if(statusIcon){statusIcon.active=!row.owned&&avatars;if(statusIcon.active)this.b.thumbnail(statusIcon,materialArtId(craftedForWorld(row.world)));}this.b.active(n,'Target',profile.growth?.target===row.id);this.b.text(n,'Status',row.owned?row.equipped?'正在使用':'已收藏':avatars?MATERIALS.find(m=>m.id===craftedForWorld(row.world))!.name.zh+' ×'+row.cost:row.cost?'商店获取':'旅途纪念');this.b.button(n,'Open',undefined,this.act(avatars?'avatar':'cosmetic',row.id),true,avatars?'ChooseAvatar_'+row.id:'Cosmetic_'+row.id);});
    }
    backpack(root:Node):void {
        const rows=filterGrowthItems(this.inventoryRows(),this.s),cosmetics=this.s.bagTab==='cosmetics'||this.s.bagTab==='avatars';
        for(const id of ['all','tools','materials','cosmetics','special']){this.b.selected(root,'BagTab_'+id,this.s.bagTab===id||id==='cosmetics'&&this.s.bagTab==='avatars');this.b.button(root,'BagTab_'+id,undefined,this.act('bag-tab',id));}
        this.b.active(root,'BagWorldFilters',this.s.bagTab==='materials');this.b.active(root,'BagCosmeticFilters',cosmetics);
        for(const id of ['all',...GROWTH_WORLDS]){this.b.selected(root,'BagWorld_'+id,(this.s.bagWorld||'all')===id);this.b.button(root,'BagWorld_'+id,undefined,this.act('bag-world',id));}
        for(const id of ['all','avatars','frames','backgrounds']){this.b.selected(root,'BagKind_'+id,this.s.bagTab==='avatars'?id==='avatars':(this.s.bagCosmetic||'all')===id);this.b.button(root,'BagKind_'+id,undefined,this.act('bag-kind',id));}
        this.b.text(root,'InventoryCount',rows.length+' 种物品');
        this.b.text(root,'InventoryTotal','共'+rows.reduce((total,item)=>total+item.quantity,0)+'件');this.b.button(root,'InventorySort',this.s.bagSort==='quantity'?'按数量':'按类型',this.act('bag-sort'));
        this.b.list(root,'BagItems',rows,(n,row)=>{if(!row)return;this.b.thumbnail(this.b.find(n,'Icon'),row.art);this.b.text(n,'Name',row.name);this.b.text(n,'Amount',row.permanent?'':compactItemQuantity(row.quantity));this.b.active(n,'QuantityBadge',!row.permanent);this.b.active(n,'Equipped',row.equipped);this.b.active(n,'Selected',row.id===this.s.selected);this.b.button(n,n.name,undefined,this.act('bag-select',row.id),true,'BagItem_'+row.id);},row=>row?.category==='avatars'?this.editor.template('BagAvatarItem'):null);
        this.b.active(root,'BagEmpty',!rows.length);
    }
    camp(root:Node):void {
        const home = root.getComponent(CampHomeView);
        if (!home) throw Error('CampHomePage 缺少 CampHomeView。');
        const features = this.app.featureStatus(), journey = this.app.growthStatus(this.s.world).firstJourney;
        home.render(this.app.campHomeStatus(), this.app.snapshot().wallet.coins, this.app.staminaStatus().lives + '/5', this.host.busy, {
            orchardAvailable: features.orchard.dailyUnlocked || features.orchard.materialUnlocked,
            dailyReady: !features.signIn.signed && features.unlocked.signin || journey.ready,
            giftsReady: features.gifts.some(gift => gift.ready),
        });
        home.bind({ primary:this.act('camp-primary'), fox:this.act('camp-fox'), workshop:this.act('page','workshop'),
            collection:this.act('page','collection'), services:this.act('page','services'), gifts:this.act('page','gifts'),
            tasks:this.act('page','quests'), wheel:this.act('page','wheel'), commissions:this.act('page','commissions'),
            milestones:this.act('page','milestones'), orchard:this.act('orchard'), back:this.act('back'), stamina:this.act('stamina') });
        const garden = root.getComponentInChildren(CampGardenView);
        if (!garden) throw Error('CampHomePage 缺少花田绑定。');
        garden.bind({ read: () => this.app.campGardenStatus(), busy: () => this.host.busy,
            command: command => this.host.act('camp-garden', JSON.stringify(command)), orders: this.act('garden-orders'), shop: this.act('garden-shop'),
            hint: message => this.host.act('garden-hint', message) });
    }
    services(root:Node):void {
        const f=this.app.featureStatus(),status=this.app.growthStatus(this.s.world),profile=this.app.snapshot();
        if (this.editor.overlayBase && this.editor.overlayPageKeys.includes('services')) {
            this.camp(this.editor.overlayBase);
            this.b.button(root,'Return',undefined,this.act('back'),!this.host.busy);
        }
        SIGN_IN_REWARDS.forEach((r,i)=>{const n=this.b.find(root,'SignDay_'+i),claimed=signDayClaimed(i,f.signIn.index,f.signIn.signed),entries=Object.entries(r);this.b.active(n,'ClaimedRewards',true);this.b.active(n,'Claimed',claimed);this.b.active(n,'Today',f.signIn.index===i);this.b.text(n,'Day','第'+(i+1)+'天');this.b.text(n,'DayState',claimed?'已领':'');
            for(let j=0;j<2;j++){this.b.active(n,'RewardSlot'+j,!!entries[j]);if(entries[j]){this.b.image(n,'Reward'+j,materialArtId(entries[j][0]));this.b.text(n,'Amount'+j,entries[j][0]==='coins'?entries[j][1]:'×'+entries[j][1]);}}
            this.b.button(n,n.name,undefined,this.act('sign-day',String(i)),true,'SignDay_'+i);
        });
        this.b.text(root,'SignInDay','累计签到 · 第'+(f.signIn.claimed+Number(!f.signIn.signed))+'天');this.b.text(root,'SignInStatus',rewardCaption(f.signIn.reward));this.b.button(root,'SignIn',f.signIn.signed?'今日已领取':'领取今日奖励',this.act('signin'),!f.signIn.signed&&!this.host.busy);
        const journey=status.firstJourney;
        this.b.text(root,'FirstJourneyProgress','累计签到 '+journey.days+'/'+journey.target+' 天');
        this.b.progress(root,'FirstJourneyBar',journey.days/journey.target);
        this.b.text(root,'FirstJourneyNote',journey.claimed?'旅途纪念已收下':journey.ownsFrame?'已拥有头像框，领取锤子与重排各1个':'');
        this.b.button(root,'ClaimFirstJourney',journey.claimed?'已收下':journey.ready?'领取纪念':'等待相聚',this.act('first-journey'),journey.ready&&!this.host.busy);
        this.b.button(root,'OpenWorkshop',undefined,this.act('page','workshop'));this.b.button(root,'OpenCollection',undefined,this.act('page','collection'));
        this.b.text(root,'WorkshopNote',status.unlocked?'有原料，可以开工了':'20个不同主线关后开放');this.b.text(root,'CollectionNote',(profile.workshop?.ownedAvatars.length||0)+'款头像 · 等你收藏更多');
        const ready=status.commissions.filter(c=>c.wins===2&&!c.claimed).length;this.b.text(root,'CampWheelChances',!f.spin.freeUsed?'免费1次':!f.spin.ticketUsed&&f.tickets?'可用花轮券':'今日已转');this.b.button(root,'OpenWheel',undefined,this.act('page','wheel'));
        this.b.active(root,'GiftReadyDot',f.gifts.some(gift=>gift.ready));
        this.b.text(root,'QuestNote',f.daily.rewarded.filter(id=>id!=='all').length+' / 3 已完成');this.b.text(root,'CommissionNote',ready?ready+'份可领取':'查看今日委托');this.b.text(root,'GiftNote',f.gifts.filter(g=>g.ready).length+'份待领取');
        for(const [name,key]of [['OpenQuests','quests'],['OpenCommissions','commissions'],['OpenGifts','gifts'],['OpenMilestones','milestones']])this.b.button(root,name,undefined,this.act('page',key));
        const stamps = status.milestones.filter(stamp => stamp.claimed).length;
        this.b.text(root,'MemoryNote',stamps+' / '+status.milestones.length+' 枚印章');
        this.b.text(root,'HarvestNote',!f.orchard.dailyUnlocked?'首通'+f.orchard.dailyUnlockClears+'关开放':f.orchard.dailyResume?'有挑战可继续':f.orchard.dailyClaimed?'今日已完成':'每日挑战已开放');
        this.b.button(root,'OrchardActivities',undefined,this.act('orchard'),f.orchard.dailyUnlocked||f.orchard.materialUnlocked);
    }
    wheel(root: Node): void {
        const f = this.app.featureStatus(), result = f.spin.result;
        const ready = !f.spin.freeUsed || !f.spin.ticketUsed && f.tickets > 0;
        this.b.text(root, 'WheelChances', (!f.spin.freeUsed ? '今日免费1次' : '免费机会已用') + ' · 花轮券 ' + f.tickets);
        SPIN_PRIZES.forEach((p, i) => {
            this.b.image(root, 'PrizeIcon_' + i, materialArtId(Object.keys(p.reward)[0]));
            this.b.text(root, 'PrizeAmount_' + i, '×' + Object.values(p.reward)[0]);
        });
        const slot = result && (result.poolVersion === SPIN_POOL_VERSION || !('coins' in result.reward)) ? result.index : 0;
        this.b.find(root, 'WheelOrigin').angle = (slot + .5) * sectorAngle;
        this.b.find(root, 'WheelPivot').angle = 0;
        this.b.text(root, 'WheelResult', result ? '上次收获：' + rewardCaption(result.reward) + ' · 已到账' : '让旅途收获一点惊喜');
        this.b.button(root, 'Spin', !f.unlocked.spin ? '首通3关后开放' : !f.spin.freeUsed ? '免费转动' : ready ? '使用1张花轮券' : '明日再来',
            this.act('spin'), f.unlocked.spin && ready);
    }
    playWheel(root: Node, index: number, finished: () => void): void {
        const origin = this.b.find(root, 'WheelOrigin'), pivot = this.b.find(root, 'WheelPivot');
        const current = Math.round(origin.angle / sectorAngle - .5);
        const count = SPIN_PRIZES.length, advance = ((index - current) % count + count) % count;
        this.b.button(root, 'Spin', '转动中…', this.act('spin'), false);
        this.b.play(pivot, finished, 'WheelTurn' + advance);
    }
    commissions(root:Node):void {
        this.worlds(root);
        const status=this.app.growthStatus(this.s.world);
        const rows=status.commissions.filter(c=>status.materials.some(m=>m.id===c.material));
        this.b.active(root,'CommissionLocked',!rows.length);
        this.b.active(root,'Commissions',!!rows.length);
        this.b.text(root,'CommissionLocked',status.unlocked?'本大园今日暂无委托，可切换其他大园。':'本大园完成20个不同主线关后\n可接取原料委托');
        this.b.list(root,'Commissions',rows,(n,c)=>{
            if(!c)return;
            const m=status.materials.find(m=>m.id===c.material)!;
            this.b.image(n,'WorldBadge',materialArtId(craftedForWorld(m.world)));
            this.b.image(n,'MaterialIcon',m.art);
            this.b.progress(n,'CommissionBar',c.wins/2);
            this.b.text(n,'Title',growthWorldName(m.world)+' · '+m.name+'采集');
            this.b.text(n,'Goal','胜利2次，获得3份'+m.name);
            this.b.text(n,'Progress',c.wins+'/2'+(c.claimed?' · 已领':''));
            this.b.button(n,'Claim',c.claimed?'已领取':c.wins===2?'收下原料':'前往大园',this.act('commission',c.id),!c.claimed,'Commission_'+c.id);
        });
    }
    quests(root:Node):void {const f=this.app.featureStatus();for(const q of DAILY_QUESTS){const done=f.daily.rewarded.includes(q.id);this.b.text(root,'Quest_'+q.id,{completed:'完成2局',wins:'获得3次胜利',connections:'完成12次连线'}[q.id]+' '+Math.min(q.target,f.daily[q.id])+'/'+q.target);this.b.text(root,'QuestReward_'+q.id,done?'✓ '+q.coins+'金币已到账':'完成后自动获得'+q.coins+'金币');this.b.progress(root,'QuestProgress_'+q.id,Math.min(q.target,f.daily[q.id])/q.target);}}
    gifts(root:Node):void {
        const rows=this.app.featureStatus().gifts.filter(g=>g.ready);this.b.active(root,'NoGifts',!rows.length);this.b.active(root,'Gifts',!!rows.length);
        this.b.list(root,'Gifts',rows,(n,g)=>{if(!g)return;const garden=REGIONAL_MATERIALS.find(m=>m.garden===g.gardenId)?.gardenName||'小园';
            this.b.image(n,'Icon','map-icon:gifts');this.b.text(n,'Name',g.kind==='welcome'?'旅途见面礼':g.kind==='stars'?'星光收藏礼':garden+'探索礼');
            this.b.text(n,'Source',g.kind==='welcome'?'初次踏上旅途的心意':g.kind==='stars'?'收集旅途星光，留下闪亮纪念':'完成本园最初6个不同主线关');
            const rewards=Object.entries(g.reward);
            for(let i=0;i<2;i++){this.b.active(n,'RewardSlot'+i,!!rewards[i]);if(rewards[i]){this.b.image(n,'Reward'+i,materialArtId(rewards[i][0]));this.b.text(n,'RewardAmount'+i,rewards[i][0]==='coins'?rewards[i][1]:'×'+rewards[i][1]);}}
            this.b.text(n,'Progress',Math.min(g.progress,g.target)+' / '+g.target+(g.kind==='stars'?' 星':g.kind==='welcome'?' 次首通':' 关'));this.b.progress(n,'GiftProgress',g.progress/g.target);
            this.b.button(n,'Claim','打开礼盒',this.act('gift',g.id),true,'ClaimGift_'+g.id);
        });
    }
    milestones(root: Node): void {
        this.worlds(root);
        const status = this.app.growthStatus(this.s.world);
        const postcard = 'POST-' + this.s.world.split('.')[1];
        const collected = status.milestones.filter(stamp => stamp.claimed).length;
        this.b.text(root, 'MilestoneTitle', growthWorldName(this.s.world) + '印章册');
        this.b.text(root, 'StampCollection', '已收集 ' + collected + ' / ' + status.milestones.length + ' 枚');
        const next=status.milestones.find(stamp=>!stamp.claimed)||status.milestones[status.milestones.length-1];
        this.b.text(root, 'MilestoneProgress', Math.min(status.clears, next.step) + '/'+next.step);
        this.b.progress(root, 'MilestoneBar', status.clears / next.step);
        this.b.image(root, 'MilestonePostcard', postcard);
        for (const m of status.milestones) {
            const node = this.b.find(root, 'Milestone_' + m.step);
            this.b.text(node, 'Name', m.name);
            this.b.text(node, 'Note', '首通 ' + m.step + ' 个主线关' + (m.step === 30 ? ' · 解锁风景' : ''));
            this.b.image(node, 'MilestoneReward_' + m.step, m.art);
            this.b.image(node, 'LockedStamp', m.art);
            this.b.active(node, 'MilestoneReward_' + m.step, m.ready || m.claimed);
            this.b.active(node, 'LockedStamp', !m.ready && !m.claimed);
            this.b.active(node, 'CollectedStamp', m.claimed);
            this.b.active(node, 'ClaimMilestone_' + m.step, !m.claimed);
            this.b.button(node, 'ClaimMilestone_' + m.step, m.ready ? '收录' : '未达成',
                this.act('milestone', String(m.step)), m.ready && !m.claimed);
        }
    }
    body(root:Node):void {this[this.s.page](root);}
}
