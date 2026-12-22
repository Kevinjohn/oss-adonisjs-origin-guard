import { configPkg } from '@adonisjs/eslint-config'

export default configPkg({
  ignores: ['build/**', 'tmp/**', 'docs/.vitepress/cache/**', 'docs/.vitepress/dist/**'],
})
