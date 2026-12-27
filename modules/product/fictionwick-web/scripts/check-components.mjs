import { globSync, readFileSync } from 'node:fs'
import ts from 'typescript'

// Keep both entry modes and future pages on the common interaction layer.
// Domain-specific behaviour belongs above these primitives, not in a fork.
const primitives = new Map(Object.entries({
  button:'Button', input:'Input', textarea:'Textarea', select:'Select',
  progress:'ProgressBar', dialog:'Dialog', details:'Disclosure', summary:'Summary',
}))
const files = globSync('src/**/*.tsx', { exclude:['src/boardui/**','src/ui-prototype/**'] })
for (const file of files) {
  const source = ts.createSourceFile(file, readFileSync(file,'utf8'),ts.ScriptTarget.Latest,false)
  const visit = node => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const name = node.tagName.getText(source)
      if (primitives.has(name)) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart(source))
        console.error(file + ' 第 ' + (line+1) + ' 行，请复用 boardui 的 ' + primitives.get(name))
        process.exitCode = 1
      }
    }
    ts.forEachChild(node,visit)
  }
  visit(source)
}
