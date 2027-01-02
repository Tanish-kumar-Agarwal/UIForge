import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      '**/.turbo/**',
      'research/**',
      'docs/**',
      'scripts/**',
    ],
  },
  ...tseslint.configs.recommended,
  {
    files: ['packages/**/*.ts'],
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: [
            'packages/agent-sdk/tests/*.ts',
            'packages/component-registry/tests/*.ts',
            'packages/component-registry/tests/fixtures/*.ts',
            'packages/contracts/tests/*.ts',
            'packages/core/tests/*.ts',
            'packages/design-engine/tests/*.ts',
            'packages/design-engine/tests/fixtures/*.ts',
            'packages/llm-sdk/tests/*.ts',
            'packages/mcp-server/tests/*.ts',
            'packages/project-analyzer/tests/*.ts',
            'packages/tokens/tests/*.ts',
          ],
          maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 64,
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
          fixStyle: 'inline-type-imports',
        },
      ],
    },
  },
);
