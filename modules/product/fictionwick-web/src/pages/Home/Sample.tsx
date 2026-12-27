import { Button, Select, Disclosure, Summary } from '../../boardui'
import { useRef, useLayoutEffect } from 'react'
import { RiArrowLeftLine, RiArrowRightLine, RiArrowRightUpLine, RiCheckLine } from '@remixicon/react'
import { useSearchParams } from 'react-router'
import signature from '../../assets/signature.svg'
import { englishSample } from './sampleEnglish'

const keySentence = '她把信翻过来，封口那道蓝线还严丝合缝。父亲那天，真的上船了吗？'
const chapters = [
  ['退信', '邮差把挂号信递给林夏，叫她签收。', '“寄件人是你自己。”他说。', '十年前的字比现在圆。她把拇指按在信封右上角，刚好盖住那个被雨洇开的“夏”。那年她十七岁，跟父亲吵了一架，把没骂完的话写在三张薄纸上，寄去他要上的那条船。', '自从那条船再没回来，母亲就不许她在家里说“要是”。'],
  ['蓝线', '邮局要拆了。柜台后面，老汪正把一捆捆退信从铁柜里搬出来。', '“你爸来过一趟，”老汪说，“那天下午，我借了他一把伞。”', keySentence, '她记得出航那天，县里的广播从早上六点就开始念船名。父亲的船排第一，六点四十离港。'],
  ['第三张纸', '回家以后，她把一碗白饭吃得一粒不剩，才去抽屉里找剪刀。', '信还是那封信。她一行一行看，看到第三张纸的背面，才发现多了一行铅笔字。', '“夏夏，爸没上船。我在汽车站等你，带上录取通知书。”', '她把三张纸重新摞好。蓝线是母亲缝的，线头藏在左边。'],
  ['末班车', '母亲在洗院子。林夏把那行字念给她听，水管里的水一直冲着同一块地砖。', '“他听说你要退学，掉头就回来了。过桥的时候，碰上了山洪。”', '十年了，她第一次听母亲说起那天的雨。雨一大，汽车站门口就积水，父亲脱了鞋，光着脚等到最后一班车。'],
  ['回信', '开学那天，林夏把讲台上的粉笔盒搬开，给班里的孩子们发了三张纸。', '“写给十年后的自己。寄不寄，都由你们。”', '她也坐下来。窗外的雨打进来，把第一行字洇开了一点。', '爸，我念完了。'],
] as const
const steps = [
  ['约定揭晓时机', '作者决定让林夏在第三章才拆信。前两章可以怀疑，不能读到信里的字。'],
  ['写完五章', '从前两章续写到结尾。第三章末尾揭开蓝线的来历，把母亲的回答留在第四章。'],
  ['试读发现提前泄底', '第二章 · 第三段'],
  ['采纳后复读', '第二章保留疑问，第三章拆信才看到父亲的笔迹。复读时，两处信息顺序已经接上。作者将第三版标为定稿。'],
]
const chineseSample = { keySentence, chapters, steps }

export function Sample({ write, english = false }: { write: () => void; english?: boolean }) {
  const { keySentence, chapters, steps } = english ? englishSample : chineseSample
  const processLabel = english ? 'Behind the Story' : '看创作过程'
  const [params, go] = useSearchParams()
  const process = params.get('view') === 'process'
  const focused = params.get('at') === 'edit'
  const requested = Number(params.get('chapter'))
  const chapter = focused ? 1 : Number.isInteger(requested) && requested >= 1 && requested <= 5 ? requested - 1 : 0
  const page = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    page.current?.scrollTo(0, 0)
    if (focused && !process) anchor.current?.scrollIntoView({ block: 'center' })
  }, [chapter, process, focused])
  const read = (n: number) => go({ view: 'sample', chapter: String(n + 1) })
  return <div className="fwSample scroll" ref={page} lang={english ? 'en' : 'zh-CN'}>
    <header className="sampleTop">
      <Button className="sampleBack" onClick={() => go({})}><RiArrowLeftLine />{english ? 'Home' : '首页'}</Button>
      <img src={signature} alt="Fictionwick" />
      <Button className="sampleStart" onClick={write}>{english ? 'Start writing' : '开始写作'}<RiArrowRightUpLine /></Button>
    </header>
    <article>
      <small>{english ? 'Read-only sample / Short story' : '只读示例　 /　 短篇小说'}</small>
      <h1>{english ? 'A Letter Ten Years Late' : '迟到十年的信'}</h1>
      <div className="sampleTabs">
        <Button aria-pressed={!process} onClick={() => read(chapter)}>{english ? 'Read the Story' : '读成稿'}</Button>
        <Button aria-pressed={process} onClick={() => go({ view: 'process', chapter: String(chapter + 1) })}>{processLabel}</Button>
      </div>
      {process ? <ol className="sampleProcess">
        {steps.map(([title, detail], i) => <li key={title}><span>{i === 3 ? <RiCheckLine /> : '0' + (i + 1)}</span>
          <h2>{title}</h2><p>{detail}</p>
          {i === 2 && <Disclosure><Summary>{english ? 'Compare drafts' : '展开修改对照'}</Summary>
            <div className="sampleEdit">
              <small>{english ? 'First draft' : '初稿'}</small><p><del>{english ? 'The letter said her father never boarded the ship.' : '信里说，父亲没有上船。'}</del></p>
              <small>{english ? 'Reader’s question' : '读者疑问'}</small><p>{english ? '“The envelope is still sealed. How does she know?”' : '“封口还在，她怎么知道？”'}</p>
              <small>{english ? 'Final draft' : '定稿'}</small><p>{keySentence}</p>
              <Button onClick={() => go({ view: 'sample', at: 'edit' })}>{english ? 'Read in context' : '回到成稿原段'}<RiArrowRightLine /></Button>
            </div></Disclosure>}
          {i === 3 && <Button className="accent" onClick={() => read(2)}>{english ? 'Read chapter three' : '读第三章'}<RiArrowRightLine /></Button>}
        </li>)}
      </ol> : <>
        <div className="sampleChap"><h2>{!english && '一二三四五'[chapter] + '　'}{chapters[chapter][0]}</h2>
          <Select aria-label={english ? 'Choose a chapter' : '选择章节'} value={chapter} onChange={e => read(Number(e.target.value))}>
            {chapters.map(([title], n) => <option key={title} value={n}>{english ? 'Chapter ' + (n + 1) : '第 ' + (n + 1) + ' 章　' + title}</option>)}
          </Select>
        </div>
        <div className="sampleProse">
          {chapters[chapter].slice(1).map(text => text === keySentence ?
            <p key={text} ref={anchor}>{focused ? <mark>{text}</mark> : text}</p> : <p key={text}>{text}</p>)}
        </div>
        <div className="samplePager"><Button disabled={chapter === 0} onClick={() => read(chapter - 1)}><RiArrowLeftLine />{english ? 'Previous' : '上一章'}</Button>
          <small>{chapter + 1} / 5</small>
          {chapter === 4 ? <Button onClick={() => go({ view: 'process' })}>{processLabel}<RiArrowRightLine /></Button>
            : <Button onClick={() => read(chapter + 1)}>{english ? 'Next' : '下一章'}<RiArrowRightLine /></Button>}
        </div>
      </>}
    </article>
  </div>
}
