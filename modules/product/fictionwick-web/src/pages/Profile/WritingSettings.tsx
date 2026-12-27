import { Button, Select, Textarea } from '../../boardui'
import { useLanguage } from '../../i18n'
import { readSkills } from '../Skills/skillCatalog'
import { usePreferences, type Preferences } from './preferences'

export function WritingSettings() {
  const { t } = useLanguage()
  const { prefs, update } = usePreferences()
  const skills = readSkills()
  const missingSkill = prefs.defaultSkill && !skills?.some(skill => skill.id === prefs.defaultSkill)
  const mode = t('默认创作方式', 'Starting mode')
  const length = t('目标字数', 'Target length')
  const language = t('写作语言', 'Writing language')
  const style = t('总监回复方式', 'Director replies')
  const skill = t('默认个人技能', 'Personal skill')
  const instructions = t('给总监的偏好', 'Notes for the director')
  const ghost = t('幽灵补全', 'Inline suggestions')
  const delay = t('停笔后等待', 'Idle time')
  const send = t('发送快捷键', 'Send shortcut')
  return <>
    <section className="prefGroup">
      <h3>{t('新故事', 'New stories')}</h3>
      <div className="prefRow">
        <div><strong>{mode}</strong><small>{t('委托前仍需确认范围和费用。', 'Delegation still requires your confirmation of scope and costs.')}</small></div>
        <Select aria-label={mode} value={prefs.writingMode}
          onChange={e => update({ writingMode: e.target.value as Preferences['writingMode'] })}>
          <option value="discuss">{t('一起构思', 'Brainstorm')}</option>
          <option value="full">{t('全权委托', 'Delegate')}</option>
        </Select>
      </div>
      <div className="prefRow">
        <div><strong>{length}</strong><small>{t('只为新作设置目标，可在作品中调整。', 'Applies only to new stories. You can adjust the target later.')}</small></div>
        <Select aria-label={length} value={prefs.writingLength}
          onChange={e => update({ writingLength: Number(e.target.value) })}>
          <option value="0">{t('系统默认', 'Default')}</option>
          {[...new Set([3000, 5000, 10000, 20000, 50000, 100000, prefs.writingLength])].filter(Boolean).sort((a,b) => a - b).map(n =>
            <option key={n} value={n}>{n.toLocaleString('en-US')} {t('字', 'chars')}</option>)}
        </Select>
      </div>
    </section>
    <section className="prefGroup">
      <h3>{t('与总监协作', 'Working with the director')}</h3>
      <div className="prefRow">
        <div><strong>{language}</strong><small>{t('不改变界面语言。', 'Does not change the interface language.')}</small></div>
        <Select aria-label={language} value={prefs.writingLanguage}
          onChange={e => update({ writingLanguage: e.target.value as Preferences['writingLanguage'] })}>
          <option value="auto">{t('跟随输入', 'Match input')}</option>
          <option value="zh">Chinese</option>
          <option value="en">English</option>
        </Select>
      </div>
      <div className="prefRow">
        <div><strong>{style}</strong></div>
        <Select aria-label={style} value={prefs.directorStyle}
          onChange={e => update({ directorStyle: e.target.value as Preferences['directorStyle'] })}>
          <option value="auto">{t('自动', 'Auto')}</option>
          <option value="brief">{t('简明直接', 'Concise')}</option>
          <option value="guide">{t('提问引导', 'Guided')}</option>
          <option value="analysis">{t('详细分析', 'Detailed')}</option>
        </Select>
      </div>
      <div className="prefRow">
        <div><strong>{skill}</strong>{!skills ? <small>{t('暂时无法读取个人技能。', 'Personal skills are unavailable.')}</small>
          : !skills.length && <small>{t('先在「创作技能」里添加个人技能。', 'Add a personal skill in Writing skills first.')}</small>}</div>
        <Select aria-label={skill} value={prefs.defaultSkill} disabled={!skills?.length && !missingSkill}
          onChange={e => update({ defaultSkill: e.target.value })}>
          <option value="">{t('不附加', 'None')}</option>
          {missingSkill && <option disabled value={prefs.defaultSkill}>{t('技能不可用', 'Unavailable')}</option>}
          {skills?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
      </div>
      <div className="prefStack">
        <strong>{instructions}</strong>
        <Textarea rows={3} maxLength={800} aria-label={instructions} value={prefs.writingInstructions}
          placeholder={t('例如，先写动作，把情绪留给读者体会。', 'For example, use actions to suggest feelings.')}
          onChange={e => update({ writingInstructions: e.target.value })} />
        <small>{t('本组设置在工作台新故事的首条消息中作为附件显示，可移除。本机演示会保留发送记录，以当次要求为先。', 'These preferences appear as removable attachments in the first message of a new studio story. The local demo keeps sent messages. Your current request takes priority.')}</small>
      </div>
    </section>
    <section className="prefGroup">
      <h3>{t('输入与发送', 'Typing and sending')}</h3>
      <div className="prefRow">
        <div><strong>{ghost}</strong><small>{t('在输入框中按 Tab 采纳，按 Esc 忽略。', 'Press Tab to accept or Esc to dismiss.')}</small></div>
        <Button className="prefSwitch" role="switch" aria-label={ghost} aria-checked={prefs.ghost}
          onClick={() => update({ ghost: !prefs.ghost })} />
      </div>
      <div className="prefRow">
        <div><strong>{delay}</strong></div>
        <Select aria-label={delay} value={prefs.ghostDelay} disabled={!prefs.ghost}
          onChange={e => update({ ghostDelay: Number(e.target.value) })}>
          {[10, 15, 20, 30].map(n => <option key={n} value={n}>{n} {t('秒', 's')}</option>)}
        </Select>
      </div>
      <div className="prefRow">
        <div><strong>{send}</strong><small>{prefs.sendKey === 'enter'
          ? t('Shift + Enter 换行。', 'Shift + Enter inserts a line break.')
          : t('Enter 换行。', 'Enter inserts a line break.')}</small></div>
        <Select aria-label={send} value={prefs.sendKey}
          onChange={e => update({ sendKey: e.target.value as Preferences['sendKey'] })}>
          <option value="enter">Enter</option>
          <option value="mod">⌘ / Ctrl + Enter</option>
        </Select>
      </div>
    </section>
  </>
}
