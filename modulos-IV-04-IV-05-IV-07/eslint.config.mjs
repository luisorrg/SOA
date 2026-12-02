import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  // Excluye dependencias, archivos compilados y recursos locales.
  {
    ignores: ['**/dist/**', '**/node_modules/**', '.local/**', '.npm-cache/**'],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  // Configura los entornos de ejecución del backend y frontend.
  {
    files: ['**/*.{js,mjs,cjs,ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
  },

  // Detecta variables sin utilizar y permite argumentos con prefijo "_".
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
);