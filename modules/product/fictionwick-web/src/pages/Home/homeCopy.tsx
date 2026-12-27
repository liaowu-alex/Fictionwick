export const englishIdeas = [
  'Ten years later, a letter in my own handwriting found its way back to town.',
  'The day Grandma moved out, she caught the wind in the courtyard and took it with her in a glass jar.',
  'I answered a call for my father. At the other end of the line was my father at twenty.',
  'As the last bus rounded the bend in the river, everyone on board called me their teacher.',
  'Only one family stayed behind in the village. They were waiting for a tree to bloom.',
  'On the last day of summer break, my sister left her name at the old station.',
]

export const englishSheets = {
  replace: 'Start a different story?',
  saved: 'Saved ideas', guide: 'How to write here',
  about: 'About Fictionwick', privacy: 'Privacy',
}

export function EnglishNotes({ sheet }: { sheet: string }) {
  if (sheet === 'about') return <>
    <p>It might be the rain on the day you left home, or something a friend once said. Sometimes it takes years to find the words.</p>
    <p>Fictionwick is a space for writing short fiction in Chinese. Start with the moment you remember best. Your creative director will help you find the characters, the conflict and the ending.</p>
    <p><small>Chinese lettering in Chenyuluoyan.</small></p>
  </>
  if (sheet === 'privacy') return <>
    <p>This preview keeps the opening and draft in this tab. Saved ideas and preferences may stay in the browser. The sample runs locally without model calls.</p>
    <p>Signing in on the website will not transfer your draft. Copy any text you want to keep before closing the tab. Use fictional details on shared devices.</p>
  </>
  return <>
    <h3>Start with a moment</h3>
    <p>Tap the landscape and write a line or choose an idea. Press Enter to open the studio or Shift + Enter for a new line.</p>
    <h3>Edit the opening</h3>
    <p>Type directly in the sample or select a line and describe a change. To save a story or use online writing tools, copy your text and open the <a href="https://fictionwick.com/" target="_blank" rel="noopener noreferrer">web studio</a>.</p>
  </>
}
