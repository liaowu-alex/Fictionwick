import { notes } from '../utils/requests'

export const ideas = [
  '十年后，一封写着我名字的退信回到了镇上。',
  '外婆搬走那天，把院子里的风也装进了玻璃瓶。',
  '我替父亲接了一通电话，对面是二十岁的他。',
  '末班车驶过河湾时，所有人都叫了我一声老师。',
  '村里只有一家人没搬走，他们在等一棵树开花。',
  '暑假最后一天，姐姐把自己的名字留在了旧车站。',
]

export function readBookmarks() {
  try {
    const value: unknown = JSON.parse(notes().get('prompts') || '[]')
    return Array.isArray(value) ? ideas.filter(text => value.includes(text)) : []
  } catch { return [] }
}
