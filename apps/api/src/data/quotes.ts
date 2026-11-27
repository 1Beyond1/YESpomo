import type { StudyQuote } from '@yespomo/shared';

export const STUDY_QUOTES: StudyQuote[] = [
  {
    text: '追风赶月莫停留，平芜尽处是春山。',
    subtext: '沉下心走完今天这一程，远方自然会慢慢清晰。',
    author: '田锡',
  },
  {
    text: '不积跬步，无以至千里；不积小流，无以成江海。',
    subtext: '每一个专注的五十分钟，都是通往考场的扎实台阶。',
    author: '荀子',
  },
  {
    text: '日拱一卒，功不唐捐。',
    subtext: '不必焦虑整座高山，先完成眼前这一页笔记。',
    author: '胡适',
  },
  {
    text: '种一棵树最好的时间是十年前，其次是现在。',
    subtext: '按下开始键的那一刻，你已经领先于犹豫。',
    author: '丹比萨·莫约',
  },
  {
    text: '慢一点没有关系，只要方向对了，稳步前行就是最快的路。',
    subtext: '考研不是百米冲刺，而是一场配速稳定的长跑。',
    author: 'YESpomo 研路札记',
  },
  {
    text: '耐得住寂寞，才守得住繁华；经得起打磨，方成大器。',
    subtext: '安静的自习室里，藏着最笃定的成长。',
    author: '林清玄',
  },
  {
    text: '博观而约取，厚积而薄发。',
    subtext: '把错题拆透，比盲目刷十套卷子更有力量。',
    author: '苏轼',
  },
  {
    text: '凡事预则立，不预则废。',
    subtext: '列好今日三件核心任务，逐个清零，心里最踏实。',
    author: '礼记·中庸',
  },
  {
    text: '知之者不如好之者，好之者不如乐之者。',
    subtext: '在一次次豁然开朗的推演中，找到学习本身的光亮。',
    author: '论语',
  },
  {
    text: '心无旁骛，方能致远。',
    subtext: '把手机放远一点，把这段时间完整留给此刻的自己。',
    author: '诸葛亮',
  },
  {
    text: '道阻且长，行则将至；行而不辍，未来可期。',
    subtext: '允许偶尔疲惫，但休息之后请继续温和地往前走。',
    author: '荀子·修身',
  },
  {
    text: '关关难过关关过，前路漫漫亦灿灿。',
    subtext: '那些反复啃不下的硬骨头，终会变成考卷上的送分题。',
    author: 'YESpomo 研路札记',
  },
  {
    text: '静而后能安，安而后能虑，虑而后能得。',
    subtext: '深呼吸三次，让心率慢下来，再翻开下一道真题。',
    author: '礼记·大学',
  },
  {
    text: '所有你此刻默默流过的汗，都会在十二月的冬日里开花。',
    subtext: '不必向谁证明努力，时间自会给出温柔的回响。',
    author: 'YESpomo 研路札记',
  },
  {
    text: '业精于勤，荒于嬉；行成于思，毁于随。',
    subtext: '每次复盘多问一句为什么，知识便真正属于你。',
    author: '韩愈',
  },
  {
    text: '星光不问赶路人，时光不负有心人。',
    subtext: '清晨的第一缕光与夜晚最后一盏灯，都记得你的坚持。',
    author: '大冰',
  },
  {
    text: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.',
    subtext: '卓越并非偶然的爆发，而是日复一日的专注节律。',
    author: 'Will Durant',
  },
  {
    text: '水滴石穿，非一日之功；冰冻三尺，非一日之寒。',
    subtext: '热力图上连绵的暖色，是你给未来的最好承诺。',
    author: '汉书',
  },
  {
    text: '既见君子，云胡不喜；既赴山海，何惧路遥。',
    subtext: '心有所向，便有源源不断的内在秩序与定力。',
    author: 'YESpomo 研路札记',
  },
  {
    text: '把注意力收回当下这一分钟，焦虑便失去了生长的土壤。',
    subtext: '做好手头这一个番茄钟，就已经是非常棒的一天。',
    author: 'YESpomo 研路札记',
  },
];

export function getDailyQuote(dateStr: string): StudyQuote {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i += 1) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) >>> 0;
  }
  return STUDY_QUOTES[hash % STUDY_QUOTES.length]!;
}
