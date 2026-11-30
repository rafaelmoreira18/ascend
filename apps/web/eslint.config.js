import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Local rule: no literal UI text. Anything a user reads comes from a dictionary (`t('ns:key')`), so a
 * sentence typed straight into JSX, or into an attribute that is read aloud or shown, is an error.
 */
const noLiteralText = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { literal: 'UI text must come from a dictionary: use t(\'ns:key\') instead of "{{text}}".' },
  },
  create(context) {
    const wordy = (value) => /\p{L}{2,}/u.test(value);
    const spoken = new Set(['aria-label', 'title', 'placeholder', 'alt', 'label']);
    return {
      JSXText(node) {
        if (wordy(node.value))
          context.report({ node, messageId: 'literal', data: { text: node.value.trim().slice(0, 40) } });
      },
      JSXAttribute(node) {
        if (!spoken.has(node.name.name) || node.value?.type !== 'Literal') return;
        if (typeof node.value.value === 'string' && wordy(node.value.value)) {
          context.report({ node, messageId: 'literal', data: { text: node.value.value.slice(0, 40) } });
        }
      },
    };
  },
};

export default tseslint.config(
  {
    ignores: [
      'dist',
      'dist-mock',
      'dev-dist',
      'coverage',
      'public',
      'docs',
      'e2e/.cache',
      'playwright-report',
      'test-results',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { ecmaVersion: 2023, globals: { ...globals.browser, ...globals.worker } },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      ascend: { rules: { 'no-literal-text': noLiteralText } },
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@/ui/*'], message: 'Import design-system pieces from "@/ui".' },
            {
              group: ['motion/react'],
              importNames: ['motion'],
              message: 'Use `m` from "motion/react-m": the app runs LazyMotion in strict mode.',
            },
          ],
        },
      ],
      'ascend/no-literal-text': 'error',
    },
  },
  {
    // The design system refers to its own files, and the style guide is an English-only developer tool.
    files: ['src/ui/**'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    files: ['src/features/styleguide/**', 'src/**/*.test.{ts,tsx}', 'src/test/**'],
    rules: { 'ascend/no-literal-text': 'off', 'react-refresh/only-export-components': 'off' },
  },
  {
    files: ['*.{js,ts}', 'scripts/**', 'e2e/**'],
    languageOptions: { globals: globals.node },
  },
);
