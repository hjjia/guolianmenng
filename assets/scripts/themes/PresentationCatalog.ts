import { ThemeId } from './ThemeCatalog';
export interface PresentationStyle {
    id:ThemeId; ink:string; muted:string; face:string; rim:string; shadow:string; accent:string; energy:string;
    glow:string; future:string; gap:string; effect:string; backdrop:string;
    device:{zh:string;en:string}; power:{zh:string;en:string};
}
export const PRESENTATION_STYLES:Record<ThemeId,PresentationStyle>={
    fruit:{id:'fruit',ink:'#633C24',muted:'#967647',face:'#FFF1CB',rim:'#D4A34F',shadow:'#6B421F',accent:'#226C4B',energy:'#90C84B',glow:'#FFEBA7',future:'#406B53',gap:'#74C8BE',effect:'#FFF2B0',backdrop:'#203E36',device:{zh:'萌芽栈桥',en:'Sprout Walkway'},power:{zh:'芽光',en:'Sprout light'}},
    pet:{id:'pet',ink:'#583E2C',muted:'#8A7656',face:'#F7EBCB',rim:'#AF8A51',shadow:'#3E3427',accent:'#245F4E',energy:'#E7BC58',glow:'#FFEDAA',future:'#3A5947',gap:'#5D7865',effect:'#FFDF8D',backdrop:'#142D29',device:{zh:'藤蔓栈道',en:'Vine Walkway'},power:{zh:'森光',en:'Forest light'}},
    ocean:{id:'ocean',ink:'#284A67',muted:'#718A9D',face:'#FFF1DD',rim:'#CBA9AE',shadow:'#153C59',accent:'#136E98',energy:'#B1E9F3',glow:'#FFD3B2',future:'#264C75',gap:'#5187AD',effect:'#D7F6FF',backdrop:'#102D50',device:{zh:'珊瑚潮径',en:'Coral Passage'},power:{zh:'潮光',en:'Tide light'}},
};
