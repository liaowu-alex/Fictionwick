interface Preview {
  title: string
  opening: string
  reply: string
  suggestion: string
}

// Fixed, local examples. A scene can follow the author's first line or supply
// its own when the visitor only gave a subject, e.g. “写一篇关于重逢的小说”.
interface Scene extends Preview {
  cue: RegExp
  lead: string
}

const scenes: Scene[] = [
  {
    cue: /退信|退回.{0,5}信/,
    title: '第七次转投',
    lead: '邮局送来一封退信。',
    opening: '小邮差把车支在桂花树下，问我这些年都搬过多少回家。我说一次也没有。她把信封翻过来，脸上那点笑慢慢没了。\n\n背面挤着七个转投地址。广州，泉州，宁波。每换一座城，就有人在旁边签一次我的名字。\n\n签到宁波，连我收笔时那个小小的倒钩，也学会了。',
    reply: '七次签名里，最让人在意的是最后那个倒钩。下一段可以让她拨通宁波的电话，听听那个人接起电话时，先叫了谁的名字。',
    suggestion: '接着写那通打到宁波的电话。',
  },
  {
    cue: /外婆.*(?:风|玻璃瓶)|把风装进/,
    title: '瓶中晚饭',
    lead: '外婆临走，从院子里装了一瓶风。',
    opening: '趁她转身去提箱子，我偷偷拔了下瓶塞。枣树哗的一声，墙根的搪瓷盆打了个转。还有个女人在灶屋里喊，吃饭啦。\n\n灶屋上个月就拆了。\n\n外婆一把按住我的手，把耳朵贴在瓶口。她听了好半天，才小声央求我，像个想再吃一块糖的孩子。\n\n“你再开一下。我想听我妈叫我。”',
    reply: '瓶子一开，外婆也成了个等妈妈喊吃饭的小姑娘。要是这瓶风每放一次就少一点，她会舍得把最后一声留给谁？',
    suggestion: '写外婆第一次舍不得打开瓶子的那晚。',
  },
  {
    cue: /父亲.*(?:电话|二十岁)|电话.*(?:父亲|爸爸)/,
    title: '一长一短',
    lead: '电话里的父亲只有二十岁。',
    opening: '我一时叫不出那声爸。听筒里有自行车的铃声，他像是跑了很远的路，喘着气问，秀兰在不在。\n\n母亲正在厨房择豆角。我把手机递过去，她还嫌手湿。那边忽然吹了两声口哨，一长一短。\n\n我看见她把掐下来的豆角尖放进了碗里。\n\n“你就说，”她低头又掐了一截，“我嫁人了。”',
    reply: '母亲听得懂那两声口哨，却想赶在年轻的父亲开口前挂掉电话。我想让她亲手接过来。你觉得她最怕他问起哪一天？',
    suggestion: '让母亲接过电话，先听他说完。',
  },
  {
    cue: /末班车.*老师|河湾.*老师/,
    title: '河湾小学',
    lead: '车子一拐进河湾，满车的人都站起来叫我老师。',
    opening: '头发花白的老太太往里挪了挪，给我腾出半张座。她从布包里掏出一本田字格，翻到最后一页，纸上整整齐齐写满了一个“家”字。\n\n“这一回，宝盖头写正了吧？”\n\n她把一截红铅笔塞进我手心。我认得封皮上那枚蓝印章。水库蓄水那年，河湾小学就沉在这条路底下了。',
    reply: '满车人等着批作业，主角却连学生的名字都叫不出来。先让他试着打一个勾，看看这些等了几十年的学生会有什么反应。',
    suggestion: '从红铅笔落在纸上的那一刻往下写。',
  },
  {
    cue: /等.{0,5}树开花|村里.*搬走/,
    title: '花期未到',
    lead: '全村只剩一对老夫妻，还在等院里的树开花。',
    opening: '拆迁队把最后一截电线卷走了。傍晚，窗台上亮起一盏煤油灯。老头搬了把矮凳，照例坐在树下替老伴儿梳头。\n\n“开了没？”她问。\n\n“还早。明天再瞧瞧。”\n\n我站在篱笆外，看见他每梳一下，就悄悄从她肩上拈走一朵白花，攥进手心里。',
    reply: '先把老人撒谎的缘由留一留。我更想看第二天清早，老伴儿趁他熟睡，把他枕边的花瓣一片片收起来。她会藏在哪里？',
    suggestion: '换到老伴儿的视角，写第二天清晨。',
  },
  {
    cue: /姐姐.*(?:车站|名字)/,
    title: '失物招领',
    lead: '姐姐把自己的名字留在了旧车站。',
    opening: '小站停用了三年，候车室里还挂着那块失物招领的黑板。姐姐踮起脚，把名字写在最下面，排在一把长柄伞和一双红雨鞋后头。\n\n回去的路上我问她，万一有人来领呢？\n\n她踩着铁轨往前走，两臂伸得平平的。\n\n“那我就跟他走呀。”\n\n第二天一早，伞和雨鞋都还在。',
    reply: '姐姐最后一句听起来像玩笑，第二天再看就有点心慌了。下一段让妹妹回到车站。除了姐姐的名字，黑板上还少了什么？',
    suggestion: '写妹妹在候车室里找到的线索。',
  },
  {
    cue: /封.{0,12}信|信封|来信|回信|书信|寄信|信箱|邮差|^信$/,
    title: '挂历背面',
    lead: '搬家的前一天，林夏收到了一封没有落款的信。',
    opening: '信封是用旧挂历糊的。对着光，能看见纸背面有半只蓝色的孔雀，尾巴上缺了最漂亮的那只眼睛。\n\n小时候家里穷，母亲每年都拿旧挂历包书皮。\n\n搬空两箱旧书，终于在一本二年级的语文课本上，找到了那半只孔雀。两张纸刚好拼出一行圆珠笔字。\n\n“别让孩子知道。”',
    reply: '我想先让信封自己说话。读者看见那行被撕开的字，就有了一个比信里写什么更急的问题。母亲当年是想瞒住哪件事？',
    suggestion: '先不拆信，写认出这行字的人。',
  },
  {
    cue: /重逢|重遇|久别|初恋|再见面|前任|前男友|前女友|爱情|言情|暗恋|破镜重圆/,
    title: '两碗馄饨',
    lead: '分开七年，两个人又坐回了巷口那家馄饨铺。',
    opening: '桌脚还是短一截。两只手同时往桌下伸，一只捏着叠好的纸巾，另一只手里是张对折三次的公交卡。\n\n老板娘端着馄饨过来，见了就笑，说你俩上回来垫的那张照片，我可还替你们收着呢。\n\n她擦干手，从钱匣子里抽出一张小小的红底合照。\n\n照片背后，盖着民政局的章。',
    reply: '两只手还记得同一件小事，这就够写出他们在一起的那些年了。接下来可以让一个人伸手去接照片，另一个人先开口。',
    suggestion: '从那张合照写起，先别让两个人和好。',
  },
  {
    cue: /悬疑|推理|凶手|案件|命案|失踪|密室|报警|恐怖|惊悚|敲门|尸体/,
    title: '门里的人',
    lead: '凌晨三点，手机收到了一张卧室的照片。',
    opening: '门外很静。楼道里的声控灯灭了，门缝底下只剩窄窄一条黑。\n\n手机响了。电话那头有人轻声说，往左边挪两步。再挪一步。好，现在蹲下。\n\n膝盖刚碰到地板，头顶就传来钥匙插进锁眼的声音。\n\n“千万别出声。”这一次，听筒里的声音和身后衣柜里的声音，严丝合缝地叠在了一起。',
    reply: '这里有两处能让人屏住呼吸的地方，门锁和衣柜。下一段只让其中一处先打开，另一处留给读者惦记。你想先看哪边？',
    suggestion: '让门先开，暂时别揭开衣柜里的秘密。',
  },
  {
    cue: /魔法|奇幻|玄幻|仙侠|妖怪|神仙|修仙|穿越|异世界|龙王|精灵|法术|时空/,
    title: '借雨',
    lead: '这座城里，只有一家铺子肯把雨赊给穷人。',
    opening: '小掌柜搬来梯子，踮脚取下最高处的青瓷罐，拔开塞子，先放出一声闷雷。\n\n“只够下一炷香。你拿什么抵？”\n\n柜台外的孩子解开衣襟，露出一片巴掌大的乌云。云底下有条干透的河，一群小得像蚂蚁的人跪在河床上，不住地往天上磕头。\n\n“等他们种出了粮食，就能还你。”',
    reply: '这场雨能救一个掌心大的村子。小掌柜要是赊出去，自己这座城今晚就没雨了。下一段写他把罐子递出去前的迟疑。',
    suggestion: '写小掌柜偷偷匀出半场雨的办法。',
  },
  {
    cue: /母亲|父亲|妈妈|爸爸|外婆|奶奶|亲情|爷爷|姥姥|家人|故乡|老家|回家/,
    title: '门框上的春天',
    lead: '卖掉老屋以前，我回去量了一次身高。',
    opening: '厨房门框上有一排铅笔道，歪歪扭扭地从膝盖爬到眉毛。小时候每逢立春，全家都得脱了鞋，背贴着门框站好。\n\n十七岁以后，最高的那条线就没再动过。底下却还有一列小小的日期，一年矮过一年。\n\n最下面那一道墨迹还新，旁边写着两个字。\n\n“扶我。”',
    reply: '长高的孩子和慢慢矮下去的长辈，都在同一扇门上留下了痕迹。我们可以从最后一笔往回写，找找那天扶住她的人。',
    suggestion: '回到上一个立春，写那道铅笔线的来历。',
  },
  {
    cue: /都市|城市|写字楼|同事|职场|公司|老板|辞职|离职|加班|上班|地铁|出租屋|裁员|北漂|上海|北京|广州|深圳/,
    title: '夜班灯',
    lead: '凌晨一点，两栋写字楼里各剩一盏灯。',
    opening: '隔着一条高架，东边窗口的人举起一张打满字的纸，翻到背面，用黑笔写了三个大字。\n\n“吃面吗？”\n\n西边的百叶窗很快拉高了半扇。一只手伸出来，比了个二。\n\n街角那家面馆的老板掀开锅盖，照旧把两碗面装进同一只塑料袋。这一回，有人说，分开装吧。明天我就不来了。',
    reply: '一顿夜宵已经成了两个人心照不宣的暗号。下一段可以写他们头一回坐到同一张桌子旁，才发现谁也不知道对方叫什么。',
    suggestion: '写两个人坐下来吃最后一顿夜宵。',
  },
]

export const trialIdeas = scenes.slice(0, 3).map(scene => scene.lead)

const tape = {
  title: '空白的十一秒',
  lead: '“听好，下一句一定要照着我说的念。”',
  opening: '录音到这里断了。\n\n修理铺的师傅把耳机摘下来，说后面还有十一秒，都是杂音，不值当再花钱。我数了数口袋里的零钱，差两块。他叹了口气，把卷了边的磁带一点一点捋平。\n\n第二遍，能听见窗外有人摇着铃铛卖冰棍。铃声停了，一个很小的孩子凑过来问。\n\n“这一遍说得像吗？”',
  reply: '我把这句话放进了一卷旧磁带里。孩子问的那一声，让人想知道这段录音是排练给谁听的。你想让谁在这时走进修理铺？',
  suggestion: '让录音里的孩子长大后走进修理铺。',
}

// Keep narrative sentences like “写信的那年……” intact.
const instruction = /^(?:请|麻烦)?你?(?:帮我|给我|替我|我想要?|想要?)?(?:写一写|创作|编写|续写|构思|[写讲来](?=一?[篇个部段则]|关于|有关|短篇|小说|故事|[：:]))(?:一?[篇个部段则])?[：:\s]*/u

function subjectOf(line: string) {
  const topic = line.replace(instruction, '')
  // “写个故事，内容是她收到一封信” and “写个关于她收到一封信的故事”.
  const detail = topic.match(/^(?:短篇)?(?:小说|故事)[，,。:：\s]+(?:内容是|讲的是|关于)?(.+)$/su)
  return (detail?.[1] ?? topic.replace(/^(?:关于|有关)/u, '')
    .replace(/的?(?:短篇)?(?:小说|故事)(?:[，。！!].*)?$/u, '')).trim()
}

// An author's opening line can contain any script. Only a restored draft
// may need the original local examples to reconstruct its manuscript.
export function preview(seed: string, language: 'en' | 'legacy' = 'en', tags: string[] = [], directions: string[] = []): Preview {
  const line = seed.trim()
  if (language === 'en') {
    const first = line ? line + (/[.!?…’”。！？」』]$/u.test(line) ? '' : '.') : 'The envelope was addressed to me.'
    return {
      title: 'Eleven Seconds',
      opening: first + '\n\n“Play it back.”\n\nI heard myself read those words aloud. On the tape, a child read them back to me.\n\nThe repairman took off his headphones. Eleven seconds left, he said. Just static. I emptied my pockets onto his counter. We were two dollars short.\n\nHe smoothed the crumpled tape with his thumb and played it again. Behind the hiss I could hear the bell of an ice cream cart. When it stopped, the child whispered,\n\n“Did I sound like her that time?”',
      reply: 'That last question makes me wonder who the child was trying to sound like. Who would you like to walk into the repair shop now?',
      suggestion: 'Let the child from the recording walk in, all grown up.',
    }
  }
  const request = instruction.test(line) || /^关于.+的(?:短篇)?(?:小说|故事)/u.test(line)
  const subject = request ? subjectOf(line) : line
  // Match the author's subject first. When open-ended, choose a local example
  // illustrating a selected technique without quoting any private passage.
  const example: Record<string, string> = {
    开头写法: '退信', 情绪起伏: '重逢', 心理描写: '故乡', 环境描写: '悬疑',
    对白: '职场', 说话语气: '旧车站', 矛盾冲突: '魔法',
  }
  const scene = scenes.find(item => item.cue.test(subject)) ??
    scenes.find(item => directions.some(prompt => item.cue.test(prompt))) ??
    scenes.find(item => item.cue.test(example[tags[0]] || ''))
  const { title, opening } = scene ?? tape
  let start = subject
  if (!subject || (request && subject.length < 8 && !/^[她他我]/u.test(subject))) {
    start = scene?.lead ?? (subject ? '“那个关于' + subject + '的问题，我终于想好怎么答了。”' : tape.lead)
  }
  const first = /[。！？…!?.”’」』，,、；：:]$/u.test(start) ? start : start + '。'
  return {
    title, opening: first + '\n\n' + opening,
    reply: 'Your sample is here. What would you like to explore next?',
    suggestion: 'Continue the scene from the same point of view.',
  }
}
