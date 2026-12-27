import hooks from 'eslint-plugin-react-hooks'
import ts from 'typescript-eslint'

export default [
  { ignores: ['**/*.js', '**/*.jsx', '**/*.mjs'] },
  ...ts.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': hooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
]
