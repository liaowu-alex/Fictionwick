export const prompts = [
  ['梳理人物', '请梳理这段故事里的人物关系，指出他们最想得到什么，又最怕失去什么。'],
  ['设计冲突', '能不能给主角一个很难两全的选择？给我两个方向。'],
  ['设计反转', '请提出两种能在前文埋下线索的反转，并说明在哪里埋伏笔。'],
  ['试试不同文风', '请用两种文风试写同一场景，告诉我哪一种更适合这个故事。'],
]
export const inChapter = [
  ['揣摩语气', '请根据我引用的文字，找出语气不自然的地方，先告诉我原因。'],
  ['检查前后逻辑', '请核对我引用的内容，看看人物知情时间和前后因果是否连贯。'],
  ['续写下一段', '请根据我引用的段落给出两种接法，保留原来的叙述视角。'],
]


const review = [
  ['检查伏笔', '从读者能看到的细节出发，按章节列出已经埋下的线索，指出哪些还没兑现。猜测请单独标明。'],
  ['检查章尾', '读到这一章的最后一段时，读者最想知道什么？请给出两处可以停笔的位置，说明下一章如何兑现。'],
  ['检查人物动机', '从主角眼下知道的事实出发，逐一核对关键决定。哪一个决定最需要补足理由？'],
  ['试读开篇', '只看我给出的开头，你在什么地方想继续读，哪里容易走神？请引用原句，再提具体建议。'],
]
export const categories = ['全部', '构思', '写作', '审读', '自定义', '收藏']
export const skills = [prompts, inChapter, review].flatMap((group, index) => group.map(([name, prompt]) =>
  ({ category: categories[index + 1], name, prompt })))

export const englishCategories: Record<string, string> = {
  全部: 'All', 构思: 'Planning', 写作: 'Writing', 审读: 'Review', 自定义: 'Custom', 收藏: 'Saved',
}
// The original names remain stable bookmark keys across both interfaces.
export const englishSkills: Record<string, [string, string]> = {
  梳理人物: ['Map relationships', 'Map the relationships in this story. What does each character want most, and what are they afraid to lose?'],
  设计冲突: ['Create a dilemma', 'Give the protagonist a choice where both options have a cost. Suggest two possibilities.'],
  设计反转: ['Plan a twist', 'Suggest two twists and show me where to plant the clues for each.'],
  试试不同文风: ['Compare styles', 'Write the same scene in two voices. Which fits this story better, and why?'],
  揣摩语气: ['Check tone', 'Read the quoted passage and explain where the tone feels unnatural.'],
  检查前后逻辑: ['Check continuity', 'Check the quoted passage for cause and effect and what each character knows at that point.'],
  续写下一段: ['Continue the scene', 'Give me two ways to continue from the quoted passage, keeping the same point of view.'],
  检查伏笔: ['Trace clues', 'List clues by chapter, using only details available to the reader. Flag loose ends and distinguish guesses from facts.'],
  检查章尾: ['Check chapter endings', 'What question does this ending leave open? Suggest two places to stop and how the next chapter could answer each question.'],
  检查人物动机: ['Check motivation', 'Given what the protagonist knows at each point, which of their decisions needs a clearer motive?'],
  试读开篇: ['Read the opening', 'Where did the opening draw you in? Where did your attention drift? Quote the lines and suggest specific changes.'],
}
