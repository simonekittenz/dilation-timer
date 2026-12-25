// Keep the TypeScript 6 compiler API local to lint until typescript-eslint supports 7.
// Run ESLint here too: eslint-plugin-svelte loads TypeScript from the working directory.
// Its ts-api-utils helper also needs 6 despite its wider peer range (see root overrides).
export { default } from 'typescript-eslint';
