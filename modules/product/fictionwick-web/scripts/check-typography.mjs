import { globSync, readFileSync } from 'node:fs'
import postcss from 'postcss'

// Only the current TypeScript app. The legacy JSX app and archived prototypes
// ship separately and do not load this stylesheet.
const files = globSync('src/**/*.css', {
  exclude: ['src/ui-prototype/**', 'src/meter.css', 'src/style.css'],
})
const read = file => postcss.parse(readFileSync(file, 'utf8'), { from: file })
const scale = 'src/typography.css'
const tokens = new Set()
read(scale).walkDecls(/^--type-/, d => tokens.add(d.prop))
const imports = read('src/studio.css').nodes.filter(n => n.name === 'import')
if (!imports.some(n => /^['"]\.\/typography\.css['"]$/.test(n.params))) {
  throw new Error('studio.css 需要引入 typography.css')
}

for (const file of files) {
  if (file === scale) continue
  read(file).walkDecls(/^(font|font-size|--type-.+)$/, d => {
    const { prop, value } = d
    if (/:lang\(|\[lang\b/i.test(d.parent.selector)) {
      console.error(file + ' 第 ' + d.source.start.line + ' 行，中英文须共用同一字号规则。', d.toString())
      process.exitCode = 1
      return
    }
    if (value === 'inherit') return
    if (file === 'src/pages/Home/home.css' && d.parent.selector === '.fwIdentity h1') return
    const token = prop === 'font'
      ? value.match(/^(?:[1-9]00 |550 )?var\((--type-[\w-]+)\)(?:\/|\s)/)?.[1]
      : value.match(/^var\((--type-[\w-]+)\)$/)?.[1]
    if (!tokens.has(token) || (prop.startsWith('--type-') && !tokens.has(prop))) {
      console.error(file + ' 第 ' + d.source.start.line + ' 行，请按 DESIGN.md 的字号等级选用变量。', d.toString())
      process.exitCode = 1
    }
  })
}
